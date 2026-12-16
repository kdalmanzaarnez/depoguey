from decimal import Decimal

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.test import TestCase

from accounts.roles import ADMIN, EMPLOYEE
from customers.models import Customer
from inventory.models import Location, Product, Stock

from .models import Order, OrderLine, StockAllocation

URL = '/api/orders/'


class CreateOrderTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.customer = Customer.objects.create(type=Customer.Type.CONSUMER, name='Sanne')
        cls.headset = Product.objects.create(sku='HS-1', name='Headset', category='headset', price=Decimal('59.99'))
        cls.mouse = Product.objects.create(sku='MS-1', name='Muis', category='mouse', price=Decimal('19.99'))
        a01 = Location.objects.create(code='A-01')
        a02 = Location.objects.create(code='A-02')
        # Headset: 2 in A-01, 5 in A-02 (7 beschikbaar). Muis: 1 in A-01.
        cls.hs_a01 = Stock.objects.create(product=cls.headset, location=a01, on_hand=2)
        cls.hs_a02 = Stock.objects.create(product=cls.headset, location=a02, on_hand=5)
        cls.ms_a01 = Stock.objects.create(product=cls.mouse, location=a01, on_hand=1)

    def setUp(self):
        self.login_with_role(EMPLOYEE)

    def login_with_role(self, role):
        user = get_user_model().objects.create_user(username=f'user-{role}')
        user.groups.add(Group.objects.get(name=role))
        self.client.force_login(user)
        self.user = user

    def post(self, lines):
        return self.client.post(URL, {'customer': self.customer.pk, 'lines': lines}, content_type='application/json')

    def reserved(self):
        return [Stock.objects.get(pk=s.pk).reserved for s in (self.hs_a01, self.hs_a02, self.ms_a01)]

    def test_order_reserves_stock_over_multiple_locations(self):
        response = self.post([{'product': self.headset.pk, 'quantity': 4}, {'product': self.mouse.pk, 'quantity': 1}])

        self.assertEqual(response.status_code, 201)
        order = Order.objects.get()
        self.assertEqual(response.data['order_number'], f'ORD-{order.pk:05d}')
        self.assertEqual(order.status, Order.Status.NEW)
        self.assertEqual(order.created_by, self.user)
        # A-01 eerst leeg, de rest uit A-02.
        self.assertEqual(self.reserved(), [2, 2, 1])
        self.assertEqual(StockAllocation.objects.count(), 3)
        self.assertEqual(OrderLine.objects.get(product=self.headset).unit_price, Decimal('59.99'))

    def test_shortage_saves_nothing(self):
        # Headset past, muis niet: ook de headset-reservering moet terugrollen.
        response = self.post([{'product': self.headset.pk, 'quantity': 3}, {'product': self.mouse.pk, 'quantity': 2}])

        self.assertEqual(response.status_code, 409)
        self.assertIn('MS-1', response.data['detail'])
        self.assertFalse(Order.objects.exists())
        self.assertFalse(OrderLine.objects.exists())
        self.assertEqual(self.reserved(), [0, 0, 0])

    def test_inactive_product_is_refused(self):
        Product.objects.filter(pk=self.mouse.pk).update(is_active=False)

        response = self.post([{'product': self.mouse.pk, 'quantity': 1}])

        self.assertEqual(response.status_code, 400)
        self.assertFalse(Order.objects.exists())

    def test_invalid_lines_are_refused(self):
        for lines in (
            [],
            [{'product': self.headset.pk, 'quantity': 0}],
            [{'product': self.headset.pk, 'quantity': 1}, {'product': self.headset.pk, 'quantity': 1}],
        ):
            with self.subTest(lines=lines):
                self.assertEqual(self.post(lines).status_code, 400)
        self.assertFalse(Order.objects.exists())

    def test_admin_can_create_order(self):
        self.login_with_role(ADMIN)

        self.assertEqual(self.post([{'product': self.mouse.pk, 'quantity': 1}]).status_code, 201)

    def test_user_without_role_is_refused(self):
        self.client.force_login(get_user_model().objects.create_user(username='zonder-rol'))

        self.assertEqual(self.post([{'product': self.mouse.pk, 'quantity': 1}]).status_code, 403)
