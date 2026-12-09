"""The page tree: ordering, ancestors, branches and moves. One query loads every page's (id, parent);
the walks below run in Python, so depth costs nothing extra and there is no recursion limit to hit."""

from django.db import transaction
from django.db.models import Count
from django.utils.text import slugify
from rest_framework.exceptions import ValidationError

from .models import Page, Record


class Tree:
    def __init__(self):
        self.rows = {p["id"]: p for p in Page.objects.values("id", "parent_id", "slug", "title", "icon", "category", "position")}
        self.kids = {}
        for row in sorted(self.rows.values(), key=lambda r: (r["position"], r["id"])):
            self.kids.setdefault(row["parent_id"], []).append(row["id"])

    def children(self, page_id):
        return self.kids.get(page_id, [])

    def walk(self, root=None):
        """(id, depth) for every page under `root` (None = the whole tree) in menu order, depth-first."""
        stack = [(pid, 0) for pid in reversed(self.children(root))]
        while stack:
            pid, depth = stack.pop()
            yield pid, depth
            stack.extend((kid, depth + 1) for kid in reversed(self.children(pid)))

    def branch(self, page_id):
        """The page and everything under it."""
        return {page_id, *(pid for pid, _ in self.walk(page_id))}

    def ancestors(self, page_id):
        """Root first, the page itself excluded."""
        chain, seen = [], {page_id}
        parent = self.rows[page_id]["parent_id"]
        while parent is not None and parent not in seen:  # `seen`: a broken (cyclic) row can't loop forever
            seen.add(parent)
            chain.append(parent)
            parent = self.rows[parent]["parent_id"]
        return chain[::-1]


def record_counts():
    return dict(Record.objects.values_list("page").annotate(n=Count("id")).values_list("page", "n"))


def flat(tree=None):
    """Every page in menu order with what the sidebar needs: depth, parent, sizes."""
    tree = tree or Tree()
    counts = record_counts()
    return [
        {
            "id": pid, "slug": tree.rows[pid]["slug"], "title": tree.rows[pid]["title"], "icon": tree.rows[pid]["icon"],
            "category": tree.rows[pid]["category"],
            "parent": tree.rows[tree.rows[pid]["parent_id"]]["slug"] if tree.rows[pid]["parent_id"] else None,
            "depth": depth, "children_count": len(tree.children(pid)), "record_count": counts.get(pid, 0),
        }
        for pid, depth in tree.walk()
    ]


def unique_slug(title, exclude_id=None):
    base = slugify(title)[:50].strip("-") or "page"
    slug, n = base, 2
    taken = Page.objects.exclude(pk=exclude_id) if exclude_id else Page.objects.all()
    while taken.filter(slug=slug).exists():
        slug, n = f"{base}-{n}", n + 1
    return slug


def _renumber(order):
    for position, pid in enumerate(order):
        Page.objects.filter(pk=pid).exclude(position=position).update(position=position)


def append_position(parent_id):
    return Page.objects.filter(parent_id=parent_id).count()


def move(page, parent, index=None):
    """Put `page` under `parent` (None = top level) at `index` among its new siblings (None = last).
    Refuses to put a page inside its own branch."""
    with transaction.atomic():
        Page.objects.select_for_update().filter(pk=page.pk).first()  # one move at a time per page
        tree = Tree()
        parent_id = parent.pk if parent else None
        if parent_id is not None and parent_id in tree.branch(page.pk):
            raise ValidationError({"parent": ["A page can't go inside itself or one of its own sub-pages."]})
        old_parent = tree.rows[page.pk]["parent_id"]
        siblings = [pid for pid in tree.children(parent_id) if pid != page.pk]
        index = len(siblings) if index is None else max(0, min(int(index), len(siblings)))
        siblings.insert(index, page.pk)
        Page.objects.filter(pk=page.pk).update(parent_id=parent_id)
        _renumber(siblings)
        if old_parent != parent_id:
            _renumber([pid for pid in tree.children(old_parent) if pid != page.pk])
    page.refresh_from_db()
    return page


def parent_options(page, tree=None):
    """Where `page` may move: every page outside its own branch, in menu order (None = top level)."""
    tree = tree or Tree()
    blocked = tree.branch(page.pk)
    return [
        {"slug": tree.rows[pid]["slug"], "title": tree.rows[pid]["title"], "depth": depth}
        for pid, depth in tree.walk()
        if pid not in blocked
    ]


def clean_category(value):
    return " ".join(str(value or "").split())[:40]


def rename_category(old, new):
    """Every page in category `old` moves to `new` ("" = no category). Renaming onto an existing
    category merges the two."""
    return Page.objects.filter(category=clean_category(old)).update(category=clean_category(new))


def reorder_categories(order):
    """`order`: category names, first to last. The top-level pages are regrouped in that order (each keeps
    its place inside its category); categories missing from `order` follow in their current order."""
    if not isinstance(order, list):
        raise ValidationError({"order": ["Send a list of category names."]})
    with transaction.atomic():
        tree = Tree()
        roots = tree.children(None)
        names = [clean_category(n) for n in order]
        for pid in roots:  # the rest, by their first page
            if tree.rows[pid]["category"] not in names:
                names.append(tree.rows[pid]["category"])
        rank = {name: i for i, name in enumerate(names)}
        _renumber(sorted(roots, key=lambda pid: rank[tree.rows[pid]["category"]]))  # stable: keeps order inside
