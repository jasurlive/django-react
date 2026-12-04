# PAGES: the page builder. People create pages in the browser, nest them as deep as they like (branches),
# give each page its own fields and fill it with records. No model per screen: a new screen is data.
#   fieldtypes.py   field types + validators (the one place to add a new one)
#   tree.py         page tree: menu order, breadcrumbs, branches, moves without cycles
#   services.py     every record write: validation, numbering, titles, search, links, CSV
#   views.py        the API (endpoint list at the top)
from django.apps import AppConfig


class PagesConfig(AppConfig):
    name = "apps.pages"
