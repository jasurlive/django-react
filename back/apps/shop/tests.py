# run: python manage.py test apps.shop
from decimal import Decimal

from rest_framework.test import APITestCase

from .models import Product


class ShopApiTests(APITestCase):
    def setUp(self):
        self.tea = Product.objects.create(name="Tea", sku="TEA", price=Decimal("2.50"), stock=5)
        self.cup = Product.objects.create(name="Cup", sku="CUP", price=Decimal("4.00"), stock=1)

    def order(self, items):
        return self.client.post("/api/orders/", {"customer_name": "Ann", "email": "a@b.uz", "items": items}, format="json")

    def test_total_is_computed_by_the_server(self):
        # a "price" sent by the browser is simply ignored
        res = self.order([{"product": self.tea.id, "quantity": 2, "price": "0.01"}, {"product": self.cup.id, "quantity": 1}])
        self.assertEqual(res.status_code, 201)
        self.assertEqual(Decimal(res.data["total"]), Decimal("9.00"))
        self.assertEqual(res.data["next_statuses"], ["paid", "cancelled"])
        self.tea.refresh_from_db()
        self.assertEqual(self.tea.stock, 3)

    def test_duplicate_lines_are_merged(self):
        res = self.order([{"product": self.tea.id, "quantity": 1}, {"product": self.tea.id, "quantity": 2}])
        self.assertEqual(len(res.data["items"]), 1)
        self.assertEqual(res.data["items"][0]["quantity"], 3)

    def test_out_of_stock_changes_nothing(self):
        res = self.order([{"product": self.tea.id, "quantity": 1}, {"product": self.cup.id, "quantity": 2}])
        self.assertEqual(res.status_code, 400)
        self.tea.refresh_from_db()
        self.assertEqual(self.tea.stock, 5)  # rolled back, even though tea alone was fine

    def test_status_flow_and_cancel_restocks(self):
        oid = self.order([{"product": self.cup.id, "quantity": 1}]).data["id"]
        self.assertEqual(self.client.post(f"/api/orders/{oid}/ship/").status_code, 400)  # not paid yet
        self.assertEqual(self.client.post(f"/api/orders/{oid}/pay/").data["status"], "paid")
        self.assertEqual(self.client.post(f"/api/orders/{oid}/cancel/").data["status"], "cancelled")
        self.cup.refresh_from_db()
        self.assertEqual(self.cup.stock, 1)
        self.assertEqual(self.client.post(f"/api/orders/{oid}/pay/").status_code, 400)  # cancelled is final

    def test_inactive_product_not_for_sale(self):
        Product.objects.filter(pk=self.tea.pk).update(is_active=False)
        self.assertEqual(self.order([{"product": self.tea.id, "quantity": 1}]).status_code, 400)
