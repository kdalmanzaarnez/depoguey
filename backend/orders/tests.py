import threading
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.db import connection
from django.test import TestCase, TransactionTestCase

from accounts.roles import ADMIN, EMPLOYEE
from customers.models import Customer
from inventory.models import Location, Product, Stock
from inventory.services import InsufficientStockError

from .models import Order, OrderLine, StockAllocation
from .services import OrderService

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


class FindOrderTests(TestCase):
    """US-06: een order terugvinden op klant of ordernummer, filteren op status."""

    @classmethod
    def setUpTestData(cls):
        from .services import OrderService

        user = get_user_model().objects.create_user(username='medewerker')
        user.groups.add(Group.objects.get(name=EMPLOYEE))
        cls.user = user
        product = Product.objects.create(sku='HS-1', name='Headset', category='headset', price=Decimal('10.00'))
        Stock.objects.create(product=product, location=Location.objects.create(code='A-01'), on_hand=10)
        sanne = Customer.objects.create(type=Customer.Type.CONSUMER, name='Sanne de Vries')
        gamehub = Customer.objects.create(type=Customer.Type.BUSINESS, name='GameHub')
        cls.sanne_order = OrderService.create_order(sanne, user, [(product, 2)])
        cls.gamehub_order = OrderService.create_order(gamehub, user, [(product, 1)])
        Order.objects.filter(pk=cls.gamehub_order.pk).update(status=Order.Status.SHIPPED)

    def setUp(self):
        self.client.force_login(self.user)

    def numbers(self, query=''):
        response = self.client.get(f'{URL}{query}')
        self.assertEqual(response.status_code, 200)
        return [order['order_number'] for order in response.data]

    def test_list_shows_newest_first(self):
        self.assertEqual(self.numbers(), [self.gamehub_order.order_number, self.sanne_order.order_number])

    def test_search_on_customer_name_and_order_number(self):
        self.assertEqual(self.numbers('?search=sanne'), [self.sanne_order.order_number])
        self.assertEqual(self.numbers(f'?search={self.gamehub_order.order_number}'), [self.gamehub_order.order_number])

    def test_filter_on_status(self):
        self.assertEqual(self.numbers('?status=shipped'), [self.gamehub_order.order_number])
        self.assertEqual(self.numbers('?status=new&search=gamehub'), [])

    def test_unknown_status_is_refused(self):
        self.assertEqual(self.client.get(f'{URL}?status=lost').status_code, 400)

    def test_detail_shows_products_quantities_and_status(self):
        response = self.client.get(f'{URL}{self.sanne_order.pk}/')

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['status'], 'new')
        self.assertEqual(response.data['customer_name'], 'Sanne de Vries')
        self.assertEqual(
            [(line['product_sku'], line['quantity']) for line in response.data['lines']], [('HS-1', 2)],
        )

    def test_user_without_role_is_refused(self):
        self.client.force_login(get_user_model().objects.create_user(username='zonder-rol'))

        self.assertEqual(self.client.get(URL).status_code, 403)
        self.assertEqual(self.client.get(f'{URL}{self.sanne_order.pk}/').status_code, 403)


class ChangeOrderTests(TestCase):
    """US-08/09: een admin past een order aan, verzendt of annuleert hem."""

    @classmethod
    def setUpTestData(cls):
        cls.headset = Product.objects.create(sku='HS-1', name='Headset', category='headset', price=Decimal('10.00'))
        cls.mouse = Product.objects.create(sku='MS-1', name='Muis', category='mouse', price=Decimal('5.00'))
        a01 = Location.objects.create(code='A-01')
        a02 = Location.objects.create(code='A-02')
        cls.hs_a01 = Stock.objects.create(product=cls.headset, location=a01, on_hand=2)
        cls.hs_a02 = Stock.objects.create(product=cls.headset, location=a02, on_hand=5)
        cls.ms_a01 = Stock.objects.create(product=cls.mouse, location=a01, on_hand=3)
        cls.customer = Customer.objects.create(type=Customer.Type.CONSUMER, name='Sanne')

    def setUp(self):
        from .services import OrderService

        admin = get_user_model().objects.create_user(username='admin')
        admin.groups.add(Group.objects.get(name=ADMIN))
        self.client.force_login(admin)
        self.order = OrderService.create_order(self.customer, admin, [(self.headset, 3)])
        self.url = f'{URL}{self.order.pk}/'

    def stock(self):
        rows = (self.hs_a01, self.hs_a02, self.ms_a01)
        return [(s.on_hand, s.reserved) for s in (Stock.objects.get(pk=r.pk) for r in rows)]

    def patch(self, lines):
        return self.client.patch(self.url, {'lines': lines}, content_type='application/json')

    def set_status(self, value):
        return self.client.post(f'{self.url}status/', {'status': value}, content_type='application/json')

    def test_changing_quantity_changes_reservation(self):
        self.assertEqual(self.stock(), [(2, 2), (5, 1), (3, 0)])

        response = self.patch([{'product': self.headset.pk, 'quantity': 1}, {'product': self.mouse.pk, 'quantity': 2}])

        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.stock(), [(2, 1), (5, 0), (3, 2)])
        self.assertEqual(StockAllocation.objects.filter(order_line__order=self.order).count(), 2)

    def test_existing_line_keeps_its_price(self):
        Product.objects.filter(pk=self.headset.pk).update(price=Decimal('99.00'))

        self.patch([{'product': self.headset.pk, 'quantity': 4}])

        self.assertEqual(OrderLine.objects.get(order=self.order).unit_price, Decimal('10.00'))

    def test_shortage_on_change_keeps_old_order(self):
        response = self.patch([{'product': self.headset.pk, 'quantity': 8}])

        self.assertEqual(response.status_code, 409)
        self.assertEqual(OrderLine.objects.get(order=self.order).quantity, 3)
        self.assertEqual(self.stock(), [(2, 2), (5, 1), (3, 0)])

    def test_ship_lowers_stock_exactly_once(self):
        self.assertEqual(self.set_status('processing').status_code, 200)
        self.assertEqual(self.set_status('shipped').status_code, 200)
        self.assertEqual(self.stock(), [(0, 0), (4, 0), (3, 0)])

        # Een tweede verzending verandert niets.
        self.assertEqual(self.set_status('shipped').status_code, 400)
        self.assertEqual(self.stock(), [(0, 0), (4, 0), (3, 0)])
        # Allocaties blijven als historie bewaard.
        self.assertEqual(StockAllocation.objects.filter(order_line__order=self.order).count(), 2)

    def test_invalid_transitions_are_refused(self):
        self.assertEqual(self.set_status('shipped').status_code, 400)  # new → shipped slaat een stap over
        self.assertEqual(self.set_status('new').status_code, 400)
        self.assertEqual(self.set_status('lost').status_code, 400)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, Order.Status.NEW)

    def test_shipped_order_cannot_be_changed(self):
        self.set_status('processing')
        self.set_status('shipped')

        self.assertEqual(self.patch([{'product': self.headset.pk, 'quantity': 1}]).status_code, 400)

    def test_employee_cannot_change_or_ship(self):
        employee = get_user_model().objects.create_user(username='medewerker')
        employee.groups.add(Group.objects.get(name=EMPLOYEE))
        self.client.force_login(employee)

        self.assertEqual(self.patch([{'product': self.headset.pk, 'quantity': 1}]).status_code, 403)
        self.assertEqual(self.set_status('processing').status_code, 403)
        self.assertEqual(self.client.get(self.url).status_code, 200)


    def test_cancel_releases_stock_once(self):
        """US-09: de order blijft zichtbaar als Geannuleerd; een tweede annulering geeft niets extra vrij."""
        self.set_status('processing')

        response = self.set_status('cancelled')

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['status'], 'cancelled')
        self.assertEqual(self.stock(), [(2, 0), (5, 0), (3, 0)])
        # Een tweede order reserveert intussen het vrijgekomen vak opnieuw.
        from .services import OrderService
        OrderService.create_order(self.customer, self.order.created_by, [(self.headset, 1)])

        self.assertEqual(self.set_status('cancelled').status_code, 200)
        self.assertEqual(self.stock(), [(2, 1), (5, 0), (3, 0)])
        self.assertEqual(self.client.get(self.url).json()['status'], 'cancelled')

    def test_cancelled_and_shipped_are_final(self):
        self.set_status('cancelled')
        self.assertEqual(self.set_status('processing').status_code, 400)
        self.assertEqual(self.patch([{'product': self.headset.pk, 'quantity': 1}]).status_code, 400)

        other = self.client.post(URL, {'customer': self.customer.pk, 'lines': [{'product': self.mouse.pk, 'quantity': 1}]},
                                 content_type='application/json').json()
        status_url = f'{URL}{other["id"]}/status/'
        self.client.post(status_url, {'status': 'processing'}, content_type='application/json')
        self.client.post(status_url, {'status': 'shipped'}, content_type='application/json')
        self.assertEqual(
            self.client.post(status_url, {'status': 'cancelled'}, content_type='application/json').status_code, 400,
        )
        self.assertEqual(self.stock()[2], (2, 0))


class DashboardTests(TestCase):
    """US-12/13/14: het dashboard toont recente orders, het populairste product en meldingen."""

    @classmethod
    def setUpTestData(cls):
        from .services import OrderService

        cls.user = get_user_model().objects.create_user(username='medewerker')
        cls.user.groups.add(Group.objects.get(name=EMPLOYEE))
        customer = Customer.objects.create(type=Customer.Type.CONSUMER, name='Sanne')
        cls.headset = Product.objects.create(sku='HS-1', name='Headset', category='headset', price=Decimal('10.00'))
        cls.mouse = Product.objects.create(sku='MS-1', name='Muis', category='mouse', price=Decimal('5.00'), min_stock=3)
        cls.empty = Product.objects.create(sku='KB-1', name='Toetsenbord', category='keyboard', price=Decimal('5.00'))
        a01 = Location.objects.create(code='A-01')
        Stock.objects.create(product=cls.headset, location=a01, on_hand=20)
        Stock.objects.create(product=cls.mouse, location=a01, on_hand=10)

        # Voorbeeld uit het plan: twee orders met headsets (3 en 1 stuks), daarnaast vijf muis-orders
        # waarvan vier geannuleerd. Headset staat in 2 orders, muis telt 1 order.
        cls.orders = [
            OrderService.create_order(customer, cls.user, [(cls.headset, 3)]),
            OrderService.create_order(customer, cls.user, [(cls.headset, 1), (cls.mouse, 1)]),
        ]
        for _ in range(4):
            order = Order.objects.create(customer=customer, created_by=cls.user, status=Order.Status.CANCELLED)
            OrderLine.objects.create(order=order, product=cls.mouse, quantity=1, unit_price=Decimal('5.00'))
            cls.orders.append(order)

    def setUp(self):
        self.client.force_login(self.user)

    def get(self):
        response = self.client.get('/api/dashboard/')
        self.assertEqual(response.status_code, 200)
        return response.json()

    def test_recent_orders_newest_first_max_five(self):
        recent = self.get()['recent_orders']

        self.assertEqual([order['id'] for order in recent], [order.pk for order in reversed(self.orders)][:5])

    def test_popular_product_ignores_cancelled_orders(self):
        self.assertEqual(self.get()['popular_product'], {'id': self.headset.pk, 'sku': 'HS-1', 'name': 'Headset', 'order_count': 2})

    def test_alerts_for_new_orders_and_low_stock(self):
        data = self.get()

        self.assertEqual(data['new_orders']['count'], 2)
        self.assertEqual({o['id'] for o in data['new_orders']['items']}, {self.orders[0].pk, self.orders[1].pk})
        # Muis: 10 fysiek, 1 gereserveerd = 9 > 3, dus geen melding. Toetsenbord heeft niets.
        self.assertEqual([p['sku'] for p in data['low_stock']['items']], ['KB-1'])

        Stock.objects.filter(product=self.mouse).update(on_hand=4)  # 4 - 1 = 3 beschikbaar, gelijk aan minimum
        self.assertEqual([p['sku'] for p in self.get()['low_stock']['items']], ['KB-1', 'MS-1'])

    def test_requires_login(self):
        self.client.logout()
        self.assertEqual(self.client.get('/api/dashboard/').status_code, 403)
class SalesReportTests(TestCase):
    """US-15: verkooprapport met maximaal vijf producten, alleen verzonden orders, alleen voor admins."""

    URL = '/api/reports/sales/'

    @classmethod
    def setUpTestData(cls):
        cls.admin = get_user_model().objects.create_user(username='admin')
        cls.admin.groups.add(Group.objects.get(name=ADMIN))
        cls.employee = get_user_model().objects.create_user(username='medewerker')
        cls.employee.groups.add(Group.objects.get(name=EMPLOYEE))
        cls.customer = Customer.objects.create(type=Customer.Type.CONSUMER, name='Sanne')
        cls.products = [
            Product.objects.create(sku=f'P-{i}', name=f'Product {i}', category='headset', price=Decimal('10.00'))
            for i in range(7)
        ]
        cls.headset = cls.products[0]

    def order(self, status, *lines):
        order = Order.objects.create(customer=self.customer, created_by=self.admin, status=status)
        for product, quantity in lines:
            OrderLine.objects.create(order=order, product=product, quantity=quantity, unit_price=Decimal('10.00'))

    def get(self):
        self.client.force_login(self.admin)
        response = self.client.get(self.URL)
        self.assertEqual(response.status_code, 200)
        return response.json()['products']

    def test_counts_units_from_shipped_orders_only(self):
        # Voorbeeld uit het plan: de ene klant koopt drie headsets, de andere één -> 4 verkochte stuks.
        self.order(Order.Status.SHIPPED, (self.headset, 3))
        self.order(Order.Status.SHIPPED, (self.headset, 1))
        for status in (Order.Status.NEW, Order.Status.PROCESSING, Order.Status.CANCELLED):
            self.order(status, (self.headset, 50))

        self.assertEqual(self.get(), [{'id': self.headset.pk, 'sku': 'P-0', 'name': 'Product 0', 'units_sold': 4}])

    def test_max_five_products_most_sold_first(self):
        # Product i verkoopt i+1 stuks; de twee minst verkochte (P-0, P-1) vallen buiten de top vijf.
        for i, product in enumerate(self.products):
            self.order(Order.Status.SHIPPED, (product, i + 1))

        self.assertEqual([(p['sku'], p['units_sold']) for p in self.get()], [(f'P-{i}', i + 1) for i in range(6, 1, -1)])

    def test_empty_without_shipped_orders(self):
        self.assertEqual(self.get(), [])

    def test_only_admins(self):
        self.client.force_login(self.employee)
        self.assertEqual(self.client.get(self.URL).status_code, 403)
        self.client.logout()
        self.assertEqual(self.client.get(self.URL).status_code, 403)


class LastItemRaceTests(TransactionTestCase):
    """Twee gelijktijdige orders voor het laatste stuk: MySQL vergrendelt de voorraadrij, dus er wint er één."""

    def test_only_one_order_gets_the_last_item(self):
        user = get_user_model().objects.create_user(username='medewerker')
        customer = Customer.objects.create(type=Customer.Type.CONSUMER, name='Sanne')
        product = Product.objects.create(sku='HS-1', name='Headset', category='headset', price=Decimal('10.00'))
        stock = Stock.objects.create(product=product, location=Location.objects.create(code='A-01'), on_hand=1)

        start = threading.Barrier(2)
        results = []

        def place_order():
            try:
                start.wait()
                OrderService.create_order(customer, user, [(product, 1)])
                results.append('ok')
            except InsufficientStockError:
                results.append('tekort')
            finally:
                connection.close()  # elke thread heeft een eigen databaseverbinding

        threads = [threading.Thread(target=place_order) for _ in range(2)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()

        self.assertEqual(sorted(results), ['ok', 'tekort'])
        self.assertEqual(Order.objects.count(), 1)
        stock.refresh_from_db()
        self.assertEqual((stock.on_hand, stock.reserved), (1, 1))


class DashboardChartTests(TestCase):
    """Grafiekdata op het dashboard: orders per status en per dag."""

    def test_status_counts_and_orders_per_day(self):
        from datetime import timedelta

        from django.utils import timezone

        user = get_user_model().objects.create_user(username='medewerker')
        user.groups.add(Group.objects.get(name=EMPLOYEE))
        customer = Customer.objects.create(type=Customer.Type.CONSUMER, name='Sanne')
        for status in ('new', 'new', 'shipped'):
            Order.objects.create(customer=customer, created_by=user, status=status)
        old = Order.objects.create(customer=customer, created_by=user, status='cancelled')
        Order.objects.filter(pk=old.pk).update(created_at=timezone.now() - timedelta(days=10))
        self.client.force_login(user)

        data = self.client.get('/api/dashboard/').json()

        self.assertEqual(
            {row['status']: row['count'] for row in data['status_counts']},
            {'new': 2, 'processing': 0, 'shipped': 1, 'cancelled': 1},
        )
        per_day = data['orders_per_day']
        self.assertEqual(len(per_day), 7)
        self.assertEqual(per_day[-1], {'date': timezone.localdate().isoformat(), 'count': 3})
        self.assertEqual(sum(day['count'] for day in per_day), 3)  # de order van 10 dagen terug valt erbuiten
