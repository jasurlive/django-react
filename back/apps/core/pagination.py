# CASE: one pagination style for the whole API. use it per view:
#   pagination_class = DefaultPagination
# or for every list at once in config/settings.py (changes all list responses to {count, results}):
#   REST_FRAMEWORK["DEFAULT_PAGINATION_CLASS"] = "apps.core.pagination.DefaultPagination"
#   REST_FRAMEWORK["PAGE_SIZE"] = 20
from rest_framework.pagination import PageNumberPagination


class DefaultPagination(PageNumberPagination):
    page_size = 20  # ?page=2
    page_size_query_param = "page_size"  # ?page_size=50
    max_page_size = 100  # so nobody asks for a million rows
