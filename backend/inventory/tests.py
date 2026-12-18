from concurrent.futures import ThreadPoolExecutor
from io import StringIO
from threading import Barrier
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.management import call_command
from django.db import DataError, IntegrityError, connection, transaction
from django.test import TestCase, TransactionTestCase

from accounts.roles import ADMIN, EMPLOYEE

from .models import Location, Product, Stock, StockMovement
from .services import InsufficientStockError, StockAllocationItem, StockError, StockService


class StockTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.product = Product.objects.create(
            sku='HS-01', name='Headset', category=Product.Category.HEADSET, price=49,
        )
        cls.location = Location.objects.create(code='A-01')

    def test_available_is_on_hand_minus_reserved(self):
        stock = Stock.objects.create(product=self.product, location=self.location, on_hand=10, reserved=3)
        self.assertEqual(stock.available, 7)

        stock.reserved = stock.on_hand
        stock.save(update_fields=['reserved'])
        self.assertEqual(stock.available, 0)

    def test_stock_is_unique_per_product_and_location(self):
        Stock.objects.create(product=self.product, location=self.location)
        Stock.objects.create(product=self.product, location=Location.objects.create(code='A-02'))
        mouse = Product.objects.create(sku='MS-01', name='Muis', category=Product.Category.MOUSE, price=25)
        Stock.objects.create(product=mouse, location=self.location)

        with self.assertRaises(IntegrityError), transaction.atomic():
            Stock.objects.create(product=self.product, location=self.location)

    def test_cannot_reduce_on_hand_below_reserved(self):
        stock = Stock.objects.create(product=self.product, location=self.location, on_hand=3, reserved=3)
        with self.assertRaises(IntegrityError), transaction.atomic():
            Stock.objects.filter(pk=stock.pk).update(on_hand=2)

    def test_quantities_cannot_be_negative(self):
        for on_hand, reserved in [(-1, 0), (3, -1)]:
            with self.subTest(on_hand=on_hand, reserved=reserved):
                with self.assertRaises((DataError, IntegrityError)), transaction.atomic():
                    Stock.objects.create(
                        product=self.product, location=self.location, on_hand=on_hand, reserved=reserved,
                    )


class DemoInventoryTests(TestCase):
    @patch.dict('os.environ', {'DEMO_PASSWORD': 'test-wachtwoord-123'})
    def test_seed_demo_creates_stock_and_orders_once(self):
        from orders.models import Order

        call_command('seed_demo', stdout=StringIO())

        headset = Product.objects.get(sku='DEMO-HS-01', is_active=True)
        self.assertTrue(Product.objects.filter(sku='DEMO-MS-01', is_active=False).exists())
        # Beginvoorraad 10 + 5; de demo-orders verzenden er 4 en reserveren er 2, allemaal uit A-01 eerst.
        self.assertEqual(
            sorted(headset.stock.values_list('location__code', 'on_hand', 'reserved')),
            [('A-01', 6, 2), ('A-02', 5, 0)],
        )
        self.assertEqual(
            sorted(Order.objects.values_list('status', flat=True)),
            ['new', 'processing', 'shipped', 'shipped', 'shipped'],
        )

        headset.stock.filter(location__code='A-01').update(on_hand=8, reserved=2)
        call_command('seed_demo', stdout=StringIO())

        # Een tweede run voegt geen producten, vakken, voorraad of orders toe.
        self.assertEqual(Product.objects.count(), 4)
        self.assertEqual(Location.objects.count(), 4)
        self.assertEqual(Stock.objects.count(), 4)
        self.assertEqual(Order.objects.count(), 5)
        stock = headset.stock.get(location__code='A-01')
        self.assertEqual((stock.on_hand, stock.reserved), (8, 2))


class ProductListTests(TestCase):
    url = '/api/products/'

    def login_as_employee(self):
        user = get_user_model().objects.create_user(username='medewerker')
        user.groups.add(Group.objects.get(name=EMPLOYEE))
        self.client.force_login(user)

    def test_employee_and_admin_can_read_products_with_available_stock(self):
        mouse = Product.objects.create(
            sku='MS-01', name='Muis', category=Product.Category.MOUSE, price=25, is_active=False,
        )
        headset = Product.objects.create(
            sku='HS-01', name='Headset', category=Product.Category.HEADSET, price=49,
        )
        Stock.objects.create(product=headset, location=Location.objects.create(code='A-01'), on_hand=10, reserved=3)
        Stock.objects.create(product=headset, location=Location.objects.create(code='A-02'), on_hand=5, reserved=1)

        for role in (EMPLOYEE, ADMIN):
            with self.subTest(role=role):
                user = get_user_model().objects.create_user(username=role)
                user.groups.add(Group.objects.get(name=role))
                self.client.force_login(user)
                response = self.client.get(self.url)

                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json(), [
                    {'id': headset.pk, 'sku': 'HS-01', 'name': 'Headset', 'category': 'headset',
                     'is_active': True, 'available': 11},
                    {'id': mouse.pk, 'sku': 'MS-01', 'name': 'Muis', 'category': 'mouse',
                     'is_active': False, 'available': 0},
                ])

    def test_anonymous_user_is_denied(self):
        self.assertEqual(self.client.get(self.url).status_code, 403)

    def test_user_without_wms_role_is_denied(self):
        self.client.force_login(get_user_model().objects.create_user(username='zonder-rol'))
        self.assertEqual(self.client.get(self.url).status_code, 403)

    def test_search_by_partial_name_or_sku(self):
        Product.objects.create(sku='HS-01', name='Stereoheadset', category=Product.Category.HEADSET, price=49)
        Product.objects.create(sku='MS-02', name='Gamingmuis', category=Product.Category.MOUSE, price=25)
        self.login_as_employee()

        for term, expected_skus in [
            ('HEAD', ['HS-01']),
            ('ms-0', ['MS-02']),
            ('toetsenbord', []),
            ('', ['HS-01', 'MS-02']),
        ]:
            with self.subTest(term=term):
                response = self.client.get(self.url, {'search': term})
                self.assertEqual(response.status_code, 200)
                self.assertEqual([product['sku'] for product in response.json()], expected_skus)

    def test_filters_by_category_and_status_with_optional_search(self):
        Product.objects.create(sku='HS-01', name='Gamingheadset', category=Product.Category.HEADSET, price=49)
        Product.objects.create(
            sku='HS-02', name='Studioheadset', category=Product.Category.HEADSET, price=59, is_active=False,
        )
        Product.objects.create(sku='MS-01', name='Gamingmuis', category=Product.Category.MOUSE, price=25)
        self.login_as_employee()

        for params, expected_skus in [
            ({'category': 'headset'}, ['HS-01', 'HS-02']),
            ({'active': 'true'}, ['HS-01', 'MS-01']),
            ({'active': 'false'}, ['HS-02']),
            ({'category': 'headset', 'active': 'true', 'search': 'gaming'}, ['HS-01']),
            ({'category': 'headset', 'active': 'true', 'search': 'studio'}, []),
            ({'category': '', 'active': ''}, ['HS-01', 'HS-02', 'MS-01']),
        ]:
            with self.subTest(params=params):
                response = self.client.get(self.url, params)
                self.assertEqual(response.status_code, 200)
                self.assertEqual([product['sku'] for product in response.json()], expected_skus)

    def test_invalid_filter_values_return_field_errors(self):
        self.login_as_employee()
        for field in ('category', 'active'):
            with self.subTest(field=field):
                response = self.client.get(self.url, {field: 'onbekend'})
                self.assertEqual(response.status_code, 400)
                self.assertIn(field, response.json())


class ProductDetailTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.product = Product.objects.create(
            sku='HS-01', name='Stereoheadset', category=Product.Category.HEADSET,
            description='Met microfoon', compatibility='PC, PS5', price='49.95',
        )
        cls.url = f'/api/products/{cls.product.pk}/'

    def login_with_role(self, role):
        user = get_user_model().objects.create_user(username=role)
        user.groups.add(Group.objects.get(name=role))
        self.client.force_login(user)

    def test_employee_and_admin_can_read_product_with_stock_per_location(self):
        Stock.objects.create(product=self.product, location=Location.objects.create(code='B-02'), on_hand=5, reserved=1)
        Stock.objects.create(product=self.product, location=Location.objects.create(code='A-01'), on_hand=10, reserved=3)

        for role in (EMPLOYEE, ADMIN):
            with self.subTest(role=role):
                self.login_with_role(role)
                response = self.client.get(self.url)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json(), {
                    'id': self.product.pk, 'sku': 'HS-01', 'name': 'Stereoheadset', 'category': 'headset',
                    'is_active': True, 'description': 'Met microfoon', 'compatibility': 'PC, PS5',
                    'price': '49.95', 'min_stock': 0, 'available': 11,
                    'stock': [
                        {'location_code': 'A-01', 'on_hand': 10, 'reserved': 3, 'available': 7},
                        {'location_code': 'B-02', 'on_hand': 5, 'reserved': 1, 'available': 4},
                    ],
                })

    def test_product_without_stock_returns_zero_and_empty_list(self):
        self.login_with_role(EMPLOYEE)
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['available'], 0)
        self.assertEqual(response.json()['stock'], [])

    def test_unknown_product_returns_not_found(self):
        self.login_with_role(EMPLOYEE)
        self.assertEqual(self.client.get(f'/api/products/{self.product.pk + 1}/').status_code, 404)

    def test_detail_requires_wms_role(self):
        self.assertEqual(self.client.get(self.url).status_code, 403)
        self.client.force_login(get_user_model().objects.create_user(username='zonder-rol'))
        self.assertEqual(self.client.get(self.url).status_code, 403)


class StockServiceTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.product = Product.objects.create(
            sku='HS-01', name='Headset', category=Product.Category.HEADSET, price='49.95',
        )
        cls.other_product = Product.objects.create(
            sku='MS-01', name='Muis', category=Product.Category.MOUSE, price='24.95',
        )
        # B-01 bewust eerder aanmaken dan A-01 zodat pk-volgorde en vakvolgorde verschillen.
        cls.loc_b = Location.objects.create(code='B-01')
        cls.loc_a1 = Location.objects.create(code='A-01')
        cls.loc_a2 = Location.objects.create(code='A-02')

    def test_reserve_stock_uses_location_code_order(self):
        stock_b = Stock.objects.create(product=self.product, location=self.loc_b, on_hand=10, reserved=0)
        stock_a1 = Stock.objects.create(product=self.product, location=self.loc_a1, on_hand=10, reserved=0)

        allocations = StockService.reserve_stock(self.product, 3)

        self.assertEqual(allocations, [StockAllocationItem(stock=stock_a1, quantity=3)])
        stock_a1.refresh_from_db()
        stock_b.refresh_from_db()
        self.assertEqual((stock_a1.on_hand, stock_a1.reserved, stock_a1.available), (10, 3, 7))
        self.assertEqual((stock_b.on_hand, stock_b.reserved), (10, 0))

    def test_reserve_stock_splits_across_multiple_locations(self):
        stock_a1 = Stock.objects.create(product=self.product, location=self.loc_a1, on_hand=4, reserved=1)
        stock_a2 = Stock.objects.create(product=self.product, location=self.loc_a2, on_hand=5, reserved=0)

        allocations = StockService.reserve_stock(self.product, 6)

        self.assertEqual(
            allocations,
            [
                StockAllocationItem(stock=stock_a1, quantity=3),
                StockAllocationItem(stock=stock_a2, quantity=3),
            ],
        )
        stock_a1.refresh_from_db()
        stock_a2.refresh_from_db()
        self.assertEqual((stock_a1.reserved, stock_a1.available), (4, 0))
        self.assertEqual((stock_a2.reserved, stock_a2.available), (3, 2))

    def test_reserve_stock_insufficient_leaves_all_rows_unchanged(self):
        stock_a1 = Stock.objects.create(product=self.product, location=self.loc_a1, on_hand=4, reserved=1)
        stock_a2 = Stock.objects.create(product=self.product, location=self.loc_a2, on_hand=2, reserved=0)

        with self.assertRaises(InsufficientStockError):
            StockService.reserve_stock(self.product, 6)

        stock_a1.refresh_from_db()
        stock_a2.refresh_from_db()
        self.assertEqual(stock_a1.reserved, 1)
        self.assertEqual(stock_a2.reserved, 0)

    def test_reserve_stock_rolls_back_earlier_product_in_outer_transaction(self):
        stock_first = Stock.objects.create(product=self.product, location=self.loc_a1, on_hand=5, reserved=0)
        Stock.objects.create(product=self.other_product, location=self.loc_a1, on_hand=1, reserved=0)

        with self.assertRaises(InsufficientStockError):
            with transaction.atomic():
                StockService.reserve_stock(self.product, 3)
                StockService.reserve_stock(self.other_product, 2)

        stock_first.refresh_from_db()
        self.assertEqual(stock_first.reserved, 0)

    def test_reserve_stock_rejects_inactive_product_and_invalid_quantity(self):
        inactive = Product.objects.create(
            sku='HS-OLD', name='Oude headset', category=Product.Category.HEADSET, price='39.95', is_active=False,
        )
        stock = Stock.objects.create(product=inactive, location=self.loc_a1, on_hand=5, reserved=0)

        with self.assertRaises(StockError):
            StockService.reserve_stock(inactive, 1)
        stock.refresh_from_db()
        self.assertEqual(stock.reserved, 0)

        for quantity in (0, -2):
            with self.subTest(quantity=quantity), self.assertRaises(ValueError):
                StockService.reserve_stock(self.product, quantity)

    def test_release_stock_restores_exact_original_locations(self):
        stock_a1 = Stock.objects.create(product=self.product, location=self.loc_a1, on_hand=4, reserved=1)
        stock_a2 = Stock.objects.create(product=self.product, location=self.loc_a2, on_hand=5, reserved=0)

        allocations = StockService.reserve_stock(self.product, 6)
        StockService.release_stock(allocations)

        stock_a1.refresh_from_db()
        stock_a2.refresh_from_db()
        # De oorspronkelijke 1 gereserveerde eenheid op A-01 blijft onaangetast.
        self.assertEqual((stock_a1.on_hand, stock_a1.reserved), (4, 1))
        self.assertEqual((stock_a2.on_hand, stock_a2.reserved), (5, 0))

    def test_release_stock_rejects_excess_without_partial_changes(self):
        stock_a1 = Stock.objects.create(product=self.product, location=self.loc_a1, on_hand=10, reserved=3)
        stock_a2 = Stock.objects.create(product=self.product, location=self.loc_a2, on_hand=5, reserved=1)

        with self.assertRaises(InsufficientStockError):
            StockService.release_stock([
                StockAllocationItem(stock=stock_a1, quantity=2),
                StockAllocationItem(stock=stock_a2, quantity=2),
            ])

        stock_a1.refresh_from_db()
        stock_a2.refresh_from_db()
        self.assertEqual(stock_a1.reserved, 3)
        self.assertEqual(stock_a2.reserved, 1)

    def test_release_stock_handles_empty_list_and_invalid_quantity(self):
        StockService.release_stock([])
        stock_a1 = Stock.objects.create(product=self.product, location=self.loc_a1, on_hand=5, reserved=2)

        for quantity in (0, -1):
            with self.subTest(quantity=quantity), self.assertRaises(ValueError):
                StockService.release_stock([StockAllocationItem(stock=stock_a1, quantity=quantity)])


class StockMovementTests(TestCase):
    """Afboeken en verplaatsen (US-05)."""

    @classmethod
    def setUpTestData(cls):
        cls.user = get_user_model().objects.create_user(username='admin')
        cls.product = Product.objects.create(
            sku='HS-01', name='Headset', category=Product.Category.HEADSET, price='49.95',
        )
        cls.loc_a = Location.objects.create(code='A-01')
        cls.loc_b = Location.objects.create(code='B-01')
        cls.stock_a = Stock.objects.create(product=cls.product, location=cls.loc_a, on_hand=10, reserved=4)

    def assert_stock(self, location, on_hand, reserved):
        stock = Stock.objects.get(product=self.product, location=location)
        self.assertEqual((stock.on_hand, stock.reserved), (on_hand, reserved))

    def assert_nothing_changed(self):
        self.assert_stock(self.loc_a, 10, 4)
        self.assertFalse(Stock.objects.filter(location=self.loc_b).exists())
        self.assertFalse(StockMovement.objects.exists())

    def test_write_off_all_available_keeps_reserved_and_logs_movement(self):
        movement = StockService.write_off(self.product, self.loc_a, 6, ' Beschadigd ', self.user)

        self.assert_stock(self.loc_a, 4, 4)
        movement.refresh_from_db()
        self.assertEqual(movement.type, StockMovement.Type.WRITE_OFF)
        self.assertEqual((movement.product, movement.from_location), (self.product, self.loc_a))
        self.assertIsNone(movement.to_location)
        self.assertEqual((movement.quantity, movement.reason), (6, 'Beschadigd'))
        self.assertEqual(movement.performed_by, self.user)

    def test_write_off_requires_reason(self):
        for reason in ('', '   '):
            with self.subTest(reason=reason), self.assertRaises(StockError):
                StockService.write_off(self.product, self.loc_a, 1, reason, self.user)
        self.assert_nothing_changed()

    def test_write_off_rejects_more_than_available(self):
        with self.assertRaises(InsufficientStockError):
            StockService.write_off(self.product, self.loc_a, 7, 'Beschadigd', self.user)
        with self.assertRaises(InsufficientStockError):
            StockService.write_off(self.product, self.loc_b, 1, 'Beschadigd', self.user)
        self.assert_nothing_changed()

    def test_transfer_to_new_location_keeps_total_and_reserved(self):
        movement = StockService.transfer(self.product, self.loc_a, self.loc_b, 6, self.user)

        self.assert_stock(self.loc_a, 4, 4)
        self.assert_stock(self.loc_b, 6, 0)
        movement.refresh_from_db()
        self.assertEqual(movement.type, StockMovement.Type.TRANSFER)
        self.assertEqual((movement.from_location, movement.to_location), (self.loc_a, self.loc_b))
        self.assertEqual((movement.quantity, movement.performed_by), (6, self.user))

    def test_transfer_adds_to_existing_location(self):
        Stock.objects.create(product=self.product, location=self.loc_b, on_hand=3, reserved=2)

        StockService.transfer(self.product, self.loc_a, self.loc_b, 5, self.user)

        self.assert_stock(self.loc_a, 5, 4)
        self.assert_stock(self.loc_b, 8, 2)

    def test_transfer_rejects_more_than_available_without_changes(self):
        with self.assertRaises(InsufficientStockError):
            StockService.transfer(self.product, self.loc_a, self.loc_b, 7, self.user)
        self.assert_nothing_changed()

    def test_transfer_rejects_same_location(self):
        with self.assertRaises(StockError):
            StockService.transfer(self.product, self.loc_a, self.loc_a, 1, self.user)
        self.assert_nothing_changed()

    def test_invalid_quantity_is_rejected(self):
        for quantity in (0, -1):
            with self.subTest(quantity=quantity):
                with self.assertRaises(ValueError):
                    StockService.write_off(self.product, self.loc_a, quantity, 'Beschadigd', self.user)
                with self.assertRaises(ValueError):
                    StockService.transfer(self.product, self.loc_a, self.loc_b, quantity, self.user)
        self.assert_nothing_changed()


class ReceiveMovementModelTests(TestCase):
    """De database bewaakt welke velden bij ontvangen horen (US-05)."""

    @classmethod
    def setUpTestData(cls):
        cls.user = get_user_model().objects.create_user(username='admin')
        cls.product = Product.objects.create(
            sku='HS-01', name='Headset', category=Product.Category.HEADSET, price='49.95',
        )
        cls.loc_a = Location.objects.create(code='A-01')
        cls.loc_b = Location.objects.create(code='B-01')

    def create_movement(self, **fields):
        return StockMovement.objects.create(
            product=self.product, quantity=5, performed_by=self.user, **fields,
        )

    def test_receive_has_only_a_target_location(self):
        movement = self.create_movement(
            type=StockMovement.Type.RECEIVE, to_location=self.loc_a, delivery_reference='PB-1001',
        )

        movement.refresh_from_db()
        self.assertIsNone(movement.from_location)
        self.assertEqual((movement.to_location, movement.delivery_reference), (self.loc_a, 'PB-1001'))

    def test_invalid_field_combinations_are_rejected(self):
        invalid = {
            'ontvangen zonder doelvak': {'type': 'receive'},
            'ontvangen met bronvak': {
                'type': 'receive', 'from_location': self.loc_a, 'to_location': self.loc_b,
            },
            'afboeken zonder bronvak': {'type': 'write_off', 'reason': 'Beschadigd'},
            'verplaatsen zonder bronvak': {'type': 'transfer', 'to_location': self.loc_b},
            'afboeken met leverreferentie': {
                'type': 'write_off', 'from_location': self.loc_a,
                'reason': 'Beschadigd', 'delivery_reference': 'PB-1001',
            },
            'verplaatsen met leverreferentie': {
                'type': 'transfer', 'from_location': self.loc_a,
                'to_location': self.loc_b, 'delivery_reference': 'PB-1001',
            },
        }
        for name, fields in invalid.items():
            with self.subTest(name), self.assertRaises(IntegrityError), transaction.atomic():
                self.create_movement(**fields)


class ReceiveStockTests(TestCase):
    """Voorraad ontvangen via de service en de API (US-05)."""

    url = '/api/stock/receive/'

    @classmethod
    def setUpTestData(cls):
        cls.product = Product.objects.create(
            sku='HS-01', name='Headset', category=Product.Category.HEADSET, price='49.95',
        )
        cls.loc_a = Location.objects.create(code='A-01')
        cls.loc_b = Location.objects.create(code='B-01')
        cls.stock = Stock.objects.create(product=cls.product, location=cls.loc_a, on_hand=10, reserved=4)

    def login_with_role(self, role):
        user = get_user_model().objects.create_user(username=f'user-{role}')
        user.groups.add(Group.objects.get(name=role))
        self.client.force_login(user)
        return user

    def post(self, **overrides):
        data = {'product': self.product.pk, 'to_location': 'A-01', 'quantity': 5, **overrides}
        return self.client.post(self.url, data=data, content_type='application/json')

    def assert_nothing_changed(self):
        self.stock.refresh_from_db()
        self.assertEqual((self.stock.on_hand, self.stock.reserved), (10, 4))
        self.assertEqual(Stock.objects.count(), 1)
        self.assertFalse(StockMovement.objects.exists())

    def test_receive_adds_to_existing_stock_and_logs_movement(self):
        user = self.login_with_role(ADMIN)
        response = self.post(delivery_reference=' PB-1001 ')

        self.assertEqual(response.status_code, 201)
        data = response.json()
        self.assertEqual((data['type'], data['quantity']), ('receive', 5))
        self.assertEqual((data['from_location'], data['to_location']), (None, 'A-01'))
        self.assertEqual((data['delivery_reference'], data['performed_by']), ('PB-1001', user.username))
        self.stock.refresh_from_db()
        self.assertEqual((self.stock.on_hand, self.stock.reserved), (15, 4))
        self.assertEqual(StockMovement.objects.get().performed_by, user)

    def test_receive_on_new_location_without_reference(self):
        self.login_with_role(ADMIN)
        self.assertEqual(self.post(to_location='B-01').status_code, 201)

        stock = Stock.objects.get(product=self.product, location=self.loc_b)
        self.assertEqual((stock.on_hand, stock.reserved), (5, 0))
        self.assertEqual(StockMovement.objects.get().delivery_reference, '')

    def test_new_product_can_be_reserved_after_receiving(self):
        user = self.login_with_role(ADMIN)
        product = Product.objects.create(
            sku='MS-01', name='Muis', category=Product.Category.MOUSE, price='24.95',
        )
        with self.assertRaises(InsufficientStockError):
            StockService.reserve_stock(product, 3)

        StockService.receive(product, self.loc_a, 3, user)

        self.assertEqual([item.quantity for item in StockService.reserve_stock(product, 3)], [3])

    def test_invalid_input_returns_field_errors(self):
        self.login_with_role(ADMIN)
        cases = [
            ({'quantity': 0}, 'quantity'),
            ({'quantity': -1}, 'quantity'),
            ({'quantity': 100_001}, 'quantity'),
            ({'quantity': 'veel'}, 'quantity'),
            ({'product': 0}, 'product'),
            ({'to_location': 'Z-99'}, 'to_location'),
            ({'to_location': ''}, 'to_location'),
            ({'delivery_reference': 'x' * 101}, 'delivery_reference'),
        ]
        for extra, field in cases:
            with self.subTest(extra=extra):
                response = self.post(**extra)
                self.assertEqual(response.status_code, 400)
                self.assertIn(field, response.json())
        self.assert_nothing_changed()

    def test_service_rejects_invalid_quantity(self):
        user = get_user_model().objects.create_user(username='admin')
        for quantity in (0, -1):
            with self.subTest(quantity=quantity), self.assertRaises(ValueError):
                StockService.receive(self.product, self.loc_a, quantity, user)
        self.assert_nothing_changed()

    def test_employee_and_anonymous_are_denied(self):
        for role in (None, EMPLOYEE):
            if role is not None:
                self.login_with_role(role)
            with self.subTest(role=role):
                self.assertEqual(self.post().status_code, 403)
        self.assert_nothing_changed()


class ReceiveRaceTests(TransactionTestCase):
    """Twee admins ontvangen tegelijk op een vak waar het product nog niet ligt."""

    def test_simultaneous_receipts_on_new_location_both_count(self):
        user = get_user_model().objects.create_user(username='admin')
        product = Product.objects.create(
            sku='HS-01', name='Headset', category=Product.Category.HEADSET, price='49.95',
        )

        # Meerdere rondes, want de botsing hangt af van de timing.
        for number in range(10):
            target = Location.objects.create(code=f'B-{number:02d}')
            barrier = Barrier(2)

            def receive():
                try:
                    barrier.wait(timeout=10)
                    StockService.receive(product, target, 3, user)
                finally:
                    connection.close()

            with ThreadPoolExecutor(max_workers=2) as executor:
                futures = [executor.submit(receive) for _ in range(2)]
            for future in futures:
                future.result()

            self.assertEqual(Stock.objects.get(product=product, location=target).on_hand, 6)

        self.assertEqual(StockMovement.objects.count(), 20)


class TransferRaceTests(TransactionTestCase):
    """Twee admins verplaatsen tegelijk naar een vak waar het product nog niet ligt."""

    def test_simultaneous_transfers_to_new_location_both_succeed(self):
        user = get_user_model().objects.create_user(username='admin')
        product = Product.objects.create(
            sku='HS-01', name='Headset', category=Product.Category.HEADSET, price='49.95',
        )
        source = Location.objects.create(code='A-01')
        stock = Stock.objects.create(product=product, location=source, on_hand=60)

        # Meerdere rondes, want de botsing hangt af van de timing.
        for number in range(10):
            target = Location.objects.create(code=f'B-{number:02d}')
            barrier = Barrier(2)

            def transfer():
                try:
                    barrier.wait(timeout=10)
                    StockService.transfer(product, source, target, 3, user)
                finally:
                    connection.close()

            with ThreadPoolExecutor(max_workers=2) as executor:
                futures = [executor.submit(transfer) for _ in range(2)]
            for future in futures:
                future.result()

            self.assertEqual(Stock.objects.get(product=product, location=target).on_hand, 6)

        stock.refresh_from_db()
        self.assertEqual(stock.on_hand, 0)


class StockActionApiTests(TestCase):
    """API voor afboeken en verplaatsen (US-05)."""

    write_off_url = '/api/stock/write-off/'
    transfer_url = '/api/stock/transfer/'
    locations_url = '/api/locations/'

    @classmethod
    def setUpTestData(cls):
        cls.product = Product.objects.create(
            sku='HS-01', name='Headset', category=Product.Category.HEADSET, price='49.95',
        )
        cls.loc_b = Location.objects.create(code='B-01')
        cls.loc_a = Location.objects.create(code='A-01', description='Bij de ingang')
        cls.stock = Stock.objects.create(product=cls.product, location=cls.loc_a, on_hand=10, reserved=4)

    def login_with_role(self, role):
        user = get_user_model().objects.create_user(username=f'user-{role}')
        user.groups.add(Group.objects.get(name=role))
        self.client.force_login(user)

    def post(self, url, **overrides):
        data = {'product': self.product.pk, 'from_location': 'A-01', 'quantity': 2, **overrides}
        return self.client.post(url, data=data, content_type='application/json')

    def assert_nothing_changed(self):
        self.stock.refresh_from_db()
        self.assertEqual((self.stock.on_hand, self.stock.reserved), (10, 4))
        self.assertEqual(Stock.objects.count(), 1)
        self.assertFalse(StockMovement.objects.exists())

    def test_admin_can_write_off(self):
        self.login_with_role(ADMIN)
        response = self.post(self.write_off_url, reason='Beschadigd')

        self.assertEqual(response.status_code, 201)
        data = response.json()
        self.assertEqual((data['type'], data['quantity'], data['reason']), ('write_off', 2, 'Beschadigd'))
        self.assertEqual((data['from_location'], data['to_location']), ('A-01', None))
        self.assertEqual(data['performed_by'], f'user-{ADMIN}')
        self.stock.refresh_from_db()
        self.assertEqual((self.stock.on_hand, self.stock.reserved), (8, 4))

    def test_admin_can_transfer(self):
        self.login_with_role(ADMIN)
        response = self.post(self.transfer_url, to_location='B-01')

        self.assertEqual(response.status_code, 201)
        data = response.json()
        self.assertEqual((data['type'], data['from_location'], data['to_location']), ('transfer', 'A-01', 'B-01'))
        product = self.client.get(f'/api/products/{self.product.pk}/').json()
        self.assertEqual(
            [(row['location_code'], row['on_hand'], row['reserved']) for row in product['stock']],
            [('A-01', 8, 4), ('B-01', 2, 0)],
        )

    def test_more_than_available_returns_conflict(self):
        self.login_with_role(ADMIN)
        for url, extra in ((self.write_off_url, {'reason': 'Kapot'}), (self.transfer_url, {'to_location': 'B-01'})):
            with self.subTest(url=url):
                response = self.post(url, quantity=7, **extra)
                self.assertEqual(response.status_code, 409)
                self.assertIn('beschikbaar 6', response.json()['detail'])
        self.assert_nothing_changed()

    def test_invalid_input_returns_field_errors(self):
        self.login_with_role(ADMIN)
        cases = [
            (self.write_off_url, {}, 'reason'),
            (self.write_off_url, {'reason': '   '}, 'reason'),
            (self.write_off_url, {'reason': 'x' * 201}, 'reason'),
            (self.write_off_url, {'reason': 'Kapot', 'quantity': 0}, 'quantity'),
            (self.write_off_url, {'reason': 'Kapot', 'product': 0}, 'product'),
            (self.transfer_url, {}, 'to_location'),
            (self.transfer_url, {'to_location': 'A-01'}, 'to_location'),
            (self.transfer_url, {'to_location': 'Z-99'}, 'to_location'),
        ]
        for url, extra, field in cases:
            with self.subTest(url=url, extra=extra):
                response = self.post(url, **extra)
                self.assertEqual(response.status_code, 400)
                self.assertIn(field, response.json())
        self.assert_nothing_changed()

    def test_missing_reason_has_clear_message(self):
        self.login_with_role(ADMIN)
        for extra in ({}, {'reason': '  '}):
            with self.subTest(extra=extra):
                self.assertEqual(
                    self.post(self.write_off_url, **extra).json(),
                    {'reason': ['Een reden is verplicht bij afboeken.']},
                )

    def test_admin_can_list_locations_by_code(self):
        self.login_with_role(ADMIN)
        self.assertEqual(self.client.get(self.locations_url).json(), [
            {'code': 'A-01', 'description': 'Bij de ingang'},
            {'code': 'B-01', 'description': ''},
        ])

    def test_employee_and_anonymous_are_denied(self):
        for role in (None, EMPLOYEE):
            if role is not None:
                self.login_with_role(role)
            with self.subTest(role=role):
                self.assertEqual(self.post(self.write_off_url, reason='Kapot').status_code, 403)
                self.assertEqual(self.post(self.transfer_url, to_location='B-01').status_code, 403)
                self.assertEqual(self.client.get(self.locations_url).status_code, 403)
        self.assert_nothing_changed()


class ProductManagementTests(TestCase):
    list_url = '/api/products/'

    @classmethod
    def setUpTestData(cls):
        cls.product = Product.objects.create(
            sku='HS-01', name='Stereoheadset', category=Product.Category.HEADSET,
            description='Met microfoon', compatibility='PC, PS5', price='49.95', min_stock=2,
        )
        cls.detail_url = f'/api/products/{cls.product.pk}/'

    def login_with_role(self, role):
        user = get_user_model().objects.create_user(username=f'user-{role}')
        user.groups.add(Group.objects.get(name=role))
        self.client.force_login(user)

    def test_admin_can_create_product(self):
        self.login_with_role(ADMIN)
        response = self.client.post(
            self.list_url,
            data={
                'sku': '  KB-01  ',
                'name': 'Mechanisch toetsenbord',
                'category': Product.Category.KEYBOARD,
                'description': 'RGB backlight',
                'compatibility': 'PC',
                'price': '89.95',
                'min_stock': 5,
            },
            content_type='application/json',
        )

        self.assertEqual(response.status_code, 201)
        data = response.json()
        self.assertEqual(data['sku'], 'KB-01')
        self.assertEqual(data['name'], 'Mechanisch toetsenbord')
        self.assertEqual(data['price'], '89.95')
        self.assertEqual(data['min_stock'], 5)
        self.assertEqual(data['available'], 0)
        self.assertEqual(data['stock'], [])
        self.assertTrue(Product.objects.filter(sku='KB-01').exists())

    def test_duplicate_sku_returns_clear_error(self):
        self.login_with_role(ADMIN)
        for sku in ('HS-01', 'hs-01'):
            with self.subTest(sku=sku):
                response = self.client.post(
                    self.list_url,
                    data={
                        'sku': sku,
                        'name': 'Dubbele headset',
                        'category': Product.Category.HEADSET,
                        'price': '39.95',
                    },
                    content_type='application/json',
                )
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json()['sku'], ['Er bestaat al een product met deze SKU.'])

        other = Product.objects.create(
            sku='MS-01', name='Gamingmuis', category=Product.Category.MOUSE, price='29.95',
        )
        # Eigen SKU behouden mag wel; SKU van ander product overnemen mag niet.
        ok_response = self.client.patch(
            f'/api/products/{other.pk}/',
            data={'sku': 'MS-01', 'name': 'Pro Gamingmuis'},
            content_type='application/json',
        )
        self.assertEqual(ok_response.status_code, 200)

        conflict_response = self.client.patch(
            f'/api/products/{other.pk}/',
            data={'sku': 'hs-01'},
            content_type='application/json',
        )
        self.assertEqual(conflict_response.status_code, 400)
        self.assertEqual(conflict_response.json()['sku'], ['Er bestaat al een product met deze SKU.'])

    def test_admin_can_update_and_deactivate_product(self):
        self.login_with_role(ADMIN)
        response = self.client.patch(
            self.detail_url,
            data={'name': 'Pro Headset', 'price': '59.95', 'min_stock': 4, 'is_active': False},
            content_type='application/json',
        )

        self.assertEqual(response.status_code, 200)
        self.product.refresh_from_db()
        self.assertEqual(self.product.name, 'Pro Headset')
        self.assertEqual(str(self.product.price), '59.95')
        self.assertEqual(self.product.min_stock, 4)
        self.assertFalse(self.product.is_active)

        filtered = self.client.get(self.list_url, {'active': 'false'})
        self.assertEqual([item['sku'] for item in filtered.json()], ['HS-01'])

    def test_admin_can_delete_product_without_stock_or_history(self):
        self.login_with_role(ADMIN)
        response = self.client.delete(self.detail_url)

        self.assertEqual(response.status_code, 204)
        self.assertFalse(Product.objects.filter(pk=self.product.pk).exists())

    def test_delete_deactivates_product_with_stock_and_blocks_reservations(self):
        location = Location.objects.create(code='A-01')
        Stock.objects.create(product=self.product, location=location, on_hand=5, reserved=0)
        self.login_with_role(ADMIN)

        response = self.client.delete(self.detail_url)

        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()['is_active'])
        self.assertIn('gedeactiveerd', response.json()['detail'])
        self.product.refresh_from_db()
        self.assertFalse(self.product.is_active)

        with self.assertRaises(StockError):
            StockService.reserve_stock(self.product, 1)

    def test_employee_and_anonymous_cannot_manage_products(self):
        payload = {
            'sku': 'CT-01', 'name': 'Controller', 'category': Product.Category.CONTROLLER, 'price': '59.95',
        }
        for role in (None, EMPLOYEE):
            with self.subTest(role=role):
                self.client.logout()
                if role is not None:
                    self.login_with_role(role)
                self.assertEqual(
                    self.client.post(self.list_url, data=payload, content_type='application/json').status_code,
                    403,
                )
                self.assertEqual(
                    self.client.patch(
                        self.detail_url, data={'name': 'Gewijzigd'}, content_type='application/json',
                    ).status_code,
                    403,
                )
                self.assertEqual(self.client.delete(self.detail_url).status_code, 403)

        self.assertFalse(Product.objects.filter(sku='CT-01').exists())
        self.product.refresh_from_db()
        self.assertEqual(self.product.name, 'Stereoheadset')
