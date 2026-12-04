"""The single source of truth for field types and validators.

Each type says which validators it accepts and how a raw value from the browser becomes the stored value.
  describe()          -> GET /api/schema/, the field editor is drawn from it (no list of types in React)
  check_definition()  -> refuses broken field settings when a field is saved (bad regex, min > max, ...)
  clean_value()       -> normalises a value on every record save (trim, lower-case email domain, exact decimals)
  run_validators()    -> checks a cleaned value against the field's validators

Add a validator: add it to VALIDATORS, list it on the types that support it, handle it in run_validators().
The field editor shows it at once.
"""

import re
from datetime import UTC, date, datetime
from decimal import Decimal, InvalidOperation

from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import EmailValidator, URLValidator
from django.utils import timezone
from django.utils.dateparse import parse_datetime

# hard limits no configuration can lift (keeps rows small and regexes cheap)
TEXT_HARD_MAX = 255
TEXTAREA_HARD_MAX = 10_000
PATTERN_MAX = 300
INTEGER_LIMIT = 2**53 - 1  # largest integer a browser holds exactly
DECIMAL_MAX_DIGITS = 20
MAX_OPTIONS = 200
FILE_MAX_MB = 50  # largest single upload any file field may allow
FILE_DEFAULT_MB = 10  # when the field sets no size limit
FILE_MAX_COUNT = 20  # most files one file field can hold
EXT_RE = re.compile(r"^[a-z0-9]{1,10}$")

# ready-made format groups for file fields; anything else goes in "Other formats" (file_extensions)
FILE_KINDS = {
    "image": {"label": "Images", "extensions": ["jpg", "jpeg", "png", "gif", "webp", "avif", "heic", "heif", "bmp", "tif", "tiff"]},
    "video": {"label": "Video", "extensions": ["mp4", "webm", "mov", "m4v", "mkv", "avi"]},
    "audio": {"label": "Audio", "extensions": ["mp3", "wav", "ogg", "oga", "m4a", "aac", "flac", "opus"]},
    "pdf": {"label": "PDF", "extensions": ["pdf"]},
    "document": {"label": "Documents", "extensions": ["doc", "docx", "odt", "rtf", "txt", "md"]},
    "spreadsheet": {"label": "Spreadsheets", "extensions": ["xls", "xlsx", "ods", "csv"]},
    "presentation": {"label": "Presentations", "extensions": ["ppt", "pptx", "odp", "key"]},
    "archive": {"label": "Archives", "extensions": ["zip", "rar", "7z", "tar", "gz"]},
}

KEY_RE = re.compile(r"^[a-z][a-z0-9_]{0,49}$")
PHONE_RE = re.compile(r"^\+?[0-9]{7,15}$")
DOMAIN_RE = re.compile(r"^(?=.{1,253}$)([a-z0-9-]+\.)+[a-z]{2,}$")


class FieldError(ValueError):
    """A value or a definition is not acceptable; the message is shown to the user."""


# kind: which input the field editor draws, and how check_definition() checks the setting
VALIDATORS = {
    "min_length": {"label": "Minimum length", "kind": "int"},
    "max_length": {"label": "Maximum length", "kind": "int"},
    "pattern": {"label": "Pattern (regex)", "kind": "regex"},
    "pattern_message": {"label": "Pattern error message", "kind": "string"},
    "min_value": {"label": "Minimum value", "kind": "number"},
    "max_value": {"label": "Maximum value", "kind": "number"},
    "decimal_places": {"label": "Decimal places (max)", "kind": "int"},
    "min_date": {"label": "Earliest date", "kind": "date"},
    "max_date": {"label": "Latest date", "kind": "date"},
    "no_past": {"label": "Not in the past", "kind": "bool"},
    "no_future": {"label": "Not in the future", "kind": "bool"},
    "allowed_domains": {"label": "Allowed email domains", "kind": "list"},
    "min_choices": {"label": "Minimum choices", "kind": "int"},
    "max_choices": {"label": "Maximum choices", "kind": "int"},
    "must_be_true": {"label": "Must be checked", "kind": "bool"},
    "unique": {"label": "Unique on this page", "kind": "bool"},
    "file_kinds": {"label": "Allowed formats", "kind": "kinds"},
    "file_extensions": {"label": "Other formats", "kind": "extensions"},
    "max_size_mb": {"label": "Max size per file (MB)", "kind": "int"},
    "max_files": {"label": "Max files", "kind": "int"},
}

TYPES = {
    "text": {"label": "Text", "validators": ["min_length", "max_length", "pattern", "pattern_message", "unique"]},
    "textarea": {"label": "Long text", "validators": ["min_length", "max_length"]},
    "email": {"label": "Email", "validators": ["max_length", "allowed_domains", "unique"]},
    "url": {"label": "Web address", "validators": ["max_length", "unique"]},
    "phone": {"label": "Phone", "validators": ["unique"]},
    "integer": {"label": "Whole number", "validators": ["min_value", "max_value", "unique"]},
    "decimal": {"label": "Decimal / money", "validators": ["min_value", "max_value", "decimal_places", "unique"]},
    "date": {"label": "Date", "validators": ["min_date", "max_date", "no_past", "no_future", "unique"]},
    "datetime": {"label": "Date and time", "validators": ["no_past", "no_future"]},
    "boolean": {"label": "Checkbox", "validators": ["must_be_true"]},
    "select": {"label": "Dropdown", "validators": [], "options": True},
    "multiselect": {"label": "Multiple choice", "validators": ["min_choices", "max_choices"], "options": True},
    "reference": {"label": "Link to a record", "validators": ["unique"], "reference": True},
    "file": {"label": "File / media", "validators": ["file_kinds", "file_extensions", "max_size_mb", "max_files"]},
}

NUMERIC = {"integer", "decimal"}
TEXTUAL = {"text", "textarea", "email", "url", "phone"}


def describe():
    """What the field editor needs to draw itself."""
    return {
        "types": [
            {
                "value": name,
                "label": spec["label"],
                "validators": spec["validators"],
                "needs_options": bool(spec.get("options")),
                "needs_reference": bool(spec.get("reference")),
            }
            for name, spec in TYPES.items()
        ],
        "validators": [{"name": name, **spec} for name, spec in VALIDATORS.items()],
        "file_kinds": [{"value": name, **spec} for name, spec in FILE_KINDS.items()],
        "limits": {
            "text_max": TEXT_HARD_MAX, "textarea_max": TEXTAREA_HARD_MAX, "max_options": MAX_OPTIONS,
            "file_max_mb": FILE_MAX_MB, "file_default_mb": FILE_DEFAULT_MB, "file_max_count": FILE_MAX_COUNT,
        },
    }


# ---------------------------------------------------------------- definitions (field editor side)


def _label(name):
    return VALIDATORS[name]["label"]


def _as_int(name, value, low, high):
    if isinstance(value, bool):
        raise FieldError(f"{_label(name)} must be a whole number.")
    try:
        value = int(str(value).strip())
    except ValueError as exc:
        raise FieldError(f"{_label(name)} must be a whole number.") from exc
    if not low <= value <= high:
        raise FieldError(f"{_label(name)} must be between {low} and {high}.")
    return value


def _as_number(name, value):
    if isinstance(value, bool):
        raise FieldError(f"{_label(name)} must be a number.")
    try:
        number = Decimal(str(value).strip())
    except InvalidOperation as exc:
        raise FieldError(f"{_label(name)} must be a number.") from exc
    if not number.is_finite():
        raise FieldError(f"{_label(name)} must be a number.")
    return int(number) if number == number.to_integral_value() else float(number)


def _check_setting(field_type, name, value):
    kind = VALIDATORS[name]["kind"]
    if kind == "int":
        high = {
            "decimal_places": 10, "min_choices": MAX_OPTIONS, "max_choices": MAX_OPTIONS,
            "max_size_mb": FILE_MAX_MB, "max_files": FILE_MAX_COUNT,
        }.get(name, TEXTAREA_HARD_MAX if field_type == "textarea" else TEXT_HARD_MAX)
        return _as_int(name, value, 1 if name in ("max_length", "max_size_mb", "max_files") else 0, high)
    if kind == "number":
        return _as_number(name, value)
    if kind == "bool":
        if value is not True:
            raise FieldError(f"{_label(name)} must be true or false.")
        return True
    if kind == "string":
        if not isinstance(value, str) or len(value) > 200:
            raise FieldError(f"{_label(name)} must be text of up to 200 characters.")
        return value.strip()
    if kind == "regex":
        if not isinstance(value, str) or len(value) > PATTERN_MAX:
            raise FieldError(f"The pattern must be text of up to {PATTERN_MAX} characters.")
        try:
            re.compile(value)
        except re.error as exc:
            raise FieldError(f"The pattern is not a valid regular expression: {exc}.") from exc
        return value
    if kind == "date":
        try:
            return date.fromisoformat(str(value)).isoformat()
        except ValueError as exc:
            raise FieldError(f"{_label(name)} must be a date (YYYY-MM-DD).") from exc
    if kind == "list":
        items = value if isinstance(value, list) else str(value).split(",")
        items = [str(i).strip().lower().lstrip("@") for i in items if str(i).strip()]
        for item in items:
            if not DOMAIN_RE.match(item):
                raise FieldError(f"{item!r} is not a domain name.")
        return items or None
    if kind == "kinds":
        items = value if isinstance(value, list) else [value]
        items = [str(i) for i in items]
        unknown = [i for i in items if i not in FILE_KINDS]
        if unknown:
            raise FieldError(f"Unknown format group {unknown[0]!r}.")
        return [k for k in FILE_KINDS if k in items] or None  # stable order
    if kind == "extensions":
        items = value if isinstance(value, list) else re.split(r"[\s,;]+", str(value))
        items = list(dict.fromkeys(str(i).strip().lower().lstrip("*").lstrip(".") for i in items if str(i).strip()))
        for item in items:
            if not EXT_RE.match(item):
                raise FieldError(f"{item!r} is not a file extension (letters and digits, like pdf or dwg).")
        if len(items) > 50:
            raise FieldError("At most 50 extra formats.")
        return items or None
    raise FieldError(f"Unknown setting {name!r}.")


def allowed_extensions(v):
    """The extensions a file field accepts, or None when it accepts any format."""
    exts = [e for kind in v.get("file_kinds", []) for e in FILE_KINDS[kind]["extensions"]] + list(v.get("file_extensions", []))
    return set(exts) or None


def check_upload(v, name, size):
    """Refuse a file the field's rules don't allow (format and size). Returns the lower-case extension."""
    ext = name.rpartition(".")[2].lower() if "." in name else ""
    allowed = allowed_extensions(v)
    if allowed is not None and ext not in allowed:
        raise FieldError(f"This format isn't allowed here. Use: {', '.join(sorted(allowed))}.")
    limit = v.get("max_size_mb", FILE_DEFAULT_MB)
    if size > limit * 1024 * 1024:
        raise FieldError(f"The file is larger than {limit} MB.")
    return ext


def check_options(options):
    if not isinstance(options, list) or not options:
        raise FieldError("Add at least one option.")
    if len(options) > MAX_OPTIONS:
        raise FieldError(f"At most {MAX_OPTIONS} options.")
    clean, seen = [], set()
    for item in options:
        if isinstance(item, str):
            item = {"value": item, "label": item}
        if not isinstance(item, dict):
            raise FieldError("Each option needs a value and a label.")
        value = str(item.get("value") or item.get("label") or "").strip()
        label = str(item.get("label") or value).strip()
        if not value or len(value) > 100 or len(label) > 100:
            raise FieldError("Options must be 1 to 100 characters.")
        if value in seen:
            raise FieldError(f"The option {value!r} is listed twice.")
        seen.add(value)
        clean.append({"value": value, "label": label})
    return clean


def check_definition(field_type, validators, options):
    """Validate and normalise a field's settings. Returns (validators, options);
    raises FieldError({"validators" | "options" | "type": message})."""
    if field_type not in TYPES:
        raise FieldError({"type": f"Unknown field type {field_type!r}."})
    spec = TYPES[field_type]
    if not isinstance(validators or {}, dict):
        raise FieldError({"validators": "Must be an object of validator settings."})

    allowed = set(spec["validators"])
    clean = {}
    for name, value in (validators or {}).items():
        if name not in allowed:
            raise FieldError({"validators": f"{name!r} can't be used on a {spec['label'].lower()} field."})
        if value in (None, "", False, []):
            continue  # "off"
        try:
            value = _check_setting(field_type, name, value)
        except FieldError as exc:
            raise FieldError({"validators": str(exc)}) from exc
        if value is not None:
            clean[name] = value

    for low, high in (("min_length", "max_length"), ("min_value", "max_value"), ("min_date", "max_date"), ("min_choices", "max_choices")):
        if low in clean and high in clean and clean[low] > clean[high]:
            raise FieldError({"validators": f"{_label(low)} is larger than {_label(high).lower()}."})
    if clean.get("no_past") and clean.get("no_future"):
        raise FieldError({"validators": "Pick either 'not in the past' or 'not in the future', not both."})
    if "pattern_message" in clean and "pattern" not in clean:
        del clean["pattern_message"]

    clean_options = []
    if spec.get("options"):
        try:
            clean_options = check_options(options)
        except FieldError as exc:
            raise FieldError({"options": str(exc)}) from exc
        if clean.get("max_choices", 0) > len(clean_options):
            raise FieldError({"validators": "Maximum choices is larger than the number of options."})
    return clean, clean_options


# ---------------------------------------------------------------- values (record side)


def is_empty(value):
    return value is None or value == "" or value == []


def _clean_text(field_type, value):
    if not isinstance(value, (str, int, float)) or isinstance(value, bool):
        raise FieldError("Must be text.")
    text = str(value).strip()
    if field_type != "textarea":
        text = " ".join(text.split())  # one line, single spaces
    if not text:
        return None
    hard = TEXTAREA_HARD_MAX if field_type == "textarea" else TEXT_HARD_MAX
    if len(text) > hard:
        raise FieldError(f"Use at most {hard} characters.")
    if field_type == "email":
        try:
            EmailValidator()(text)
        except DjangoValidationError as exc:
            raise FieldError("Enter a valid email address.") from exc
        local, _, domain = text.rpartition("@")
        return f"{local}@{domain.lower()}"
    if field_type == "url":
        try:
            URLValidator(schemes=["http", "https"])(text)
        except DjangoValidationError as exc:
            raise FieldError("Enter a web address starting with http:// or https://.") from exc
    if field_type == "phone":
        text = re.sub(r"[\s\-().]", "", text)
        if not PHONE_RE.match(text):
            raise FieldError("Enter a phone number with 7 to 15 digits, optionally starting with +.")
    return text


def _clean_number(field_type, value):
    if isinstance(value, bool):
        raise FieldError("Enter a number.")
    text = str(value).strip()
    if field_type == "decimal":
        text = text.replace(",", "")  # "1,250.50" -> 1250.50
    try:
        number = Decimal(text)
    except InvalidOperation as exc:
        raise FieldError("Enter a whole number." if field_type == "integer" else "Enter a number.") from exc
    if not number.is_finite():
        raise FieldError("Enter a number.")
    if field_type == "integer":
        if number != number.to_integral_value():
            raise FieldError("Enter a whole number.")
        if abs(number) > INTEGER_LIMIT:
            raise FieldError("This number is too large.")
        return int(number)
    if len(number.as_tuple().digits) > DECIMAL_MAX_DIGITS:
        raise FieldError(f"Use at most {DECIMAL_MAX_DIGITS} digits.")
    return format(number.normalize(), "f")  # a string, so JSON loses no precision ("1250.5")


def clean_value(field_type, value, options=()):
    """Turn what the browser sent into the stored value. Empty -> None (False for checkboxes)."""
    if field_type == "boolean":
        if value in (None, ""):
            return False
        if not isinstance(value, bool):
            raise FieldError("Must be true or false.")
        return value
    if is_empty(value):
        return None
    if field_type in TEXTUAL:
        return _clean_text(field_type, value)
    if field_type in NUMERIC:
        return _clean_number(field_type, value)
    if field_type == "date":
        try:
            return date.fromisoformat(str(value)).isoformat()
        except ValueError as exc:
            raise FieldError("Enter a date as YYYY-MM-DD.") from exc
    if field_type == "datetime":
        parsed = parse_datetime(str(value)) if isinstance(value, str) else None
        if parsed is None:
            raise FieldError("Enter a date and time.")
        if timezone.is_naive(parsed):
            parsed = timezone.make_aware(parsed)
        return parsed.astimezone(UTC).isoformat().replace("+00:00", "Z")
    if field_type == "select":
        value = str(value)
        if value not in {o["value"] for o in options}:
            raise FieldError("Pick one of the listed options.")
        return value
    if field_type == "multiselect":
        if not isinstance(value, list):
            raise FieldError("Pick options from the list.")
        allowed = [o["value"] for o in options]
        picked = {str(v) for v in value}
        if not picked <= set(allowed):
            raise FieldError("Pick options from the list.")
        return [v for v in allowed if v in picked]  # stable order, no duplicates
    if field_type == "file":
        # the browser sends back what it got: [{"id": 3, "name": ...}] or plain ids; only the ids count,
        # services.clean_data swaps them for the stored file details
        items = value if isinstance(value, list) else [value]
        ids = []
        for item in items:
            raw = item.get("id") if isinstance(item, dict) else item
            if isinstance(raw, bool) or not isinstance(raw, (int, str)) or not str(raw).isdigit():
                raise FieldError("Upload the file again.")
            ids.append(int(raw))
        ids = list(dict.fromkeys(ids))
        if len(ids) > FILE_MAX_COUNT:
            raise FieldError(f"At most {FILE_MAX_COUNT} files.")
        return ids or None
    if field_type == "reference":
        if isinstance(value, bool):
            raise FieldError("Pick a record.")
        try:
            return int(value)
        except (TypeError, ValueError) as exc:
            raise FieldError("Pick a record.") from exc
    raise FieldError(f"Unknown field type {field_type!r}.")


def _to_date(text):
    return datetime.fromisoformat(text.replace("Z", "+00:00")).date() if "T" in text else date.fromisoformat(text)


def run_validators(field_type, value, v):
    """Check a cleaned, non-empty value against the field's validators (`unique` needs the DB: services.py)."""
    if field_type in TEXTUAL:
        if "min_length" in v and len(value) < v["min_length"]:
            raise FieldError(f"Use at least {v['min_length']} characters.")
        if "max_length" in v and len(value) > v["max_length"]:
            raise FieldError(f"Use at most {v['max_length']} characters.")
        if "pattern" in v and not re.fullmatch(v["pattern"], value):
            raise FieldError(v.get("pattern_message") or "The value doesn't have the expected format.")
        if "allowed_domains" in v:
            domain = value.rpartition("@")[2]
            if not any(domain == d or domain.endswith("." + d) for d in v["allowed_domains"]):
                raise FieldError(f"Use an address at {', '.join(v['allowed_domains'])}.")
    elif field_type in NUMERIC:
        number = Decimal(str(value))
        if "min_value" in v and number < Decimal(str(v["min_value"])):
            raise FieldError(f"Must be at least {v['min_value']}.")
        if "max_value" in v and number > Decimal(str(v["max_value"])):
            raise FieldError(f"Must be at most {v['max_value']}.")
        if "decimal_places" in v and max(0, -number.as_tuple().exponent) > v["decimal_places"]:
            raise FieldError(f"Use at most {v['decimal_places']} decimal places.")
    elif field_type in ("date", "datetime"):
        day = _to_date(value)
        today = timezone.localdate()
        if "min_date" in v and day < date.fromisoformat(v["min_date"]):
            raise FieldError(f"Must be on or after {v['min_date']}.")
        if "max_date" in v and day > date.fromisoformat(v["max_date"]):
            raise FieldError(f"Must be on or before {v['max_date']}.")
        if v.get("no_past") and day < today:
            raise FieldError("Can't be in the past.")
        if v.get("no_future") and day > today:
            raise FieldError("Can't be in the future.")
    elif field_type == "boolean":
        if v.get("must_be_true") and value is not True:
            raise FieldError("This must be checked.")
    elif field_type == "multiselect":
        if "min_choices" in v and len(value) < v["min_choices"]:
            raise FieldError(f"Pick at least {v['min_choices']}.")
        if "max_choices" in v and len(value) > v["max_choices"]:
            raise FieldError(f"Pick at most {v['max_choices']}.")
    elif field_type == "file":
        if "max_files" in v and len(value) > v["max_files"]:
            raise FieldError(f"Attach at most {v['max_files']} file{'s' if v['max_files'] != 1 else ''}.")
    return value
