import os

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from accounts.roles import ADMIN, EMPLOYEE
from customers.models import Customer
from inventory.models import Location, Product, Stock
from orders.models import Order
from orders.services import OrderService

DEMO_USERS = [
    {'username': 'medewerker', 'first_name': 'Demo', 'last_name': 'Medewerker', 'role': EMPLOYEE, 'is_staff': False},
    {'username': 'admin', 'first_name': 'Demo', 'last_name': 'Admin', 'role': ADMIN, 'is_staff': True},
]


class Command(BaseCommand):
    help = (
        'Zet demogebruikers terug naar hun beginstand en voegt demoproducten met beginvoorraad, '
        'demoklanten en (in een lege database) demo-orders toe.'
    )

    @transaction.atomic
    def handle(self, *args, **options):
        password = os.environ.get('DEMO_PASSWORD')
        if not password:
            raise CommandError('DEMO_PASSWORD ontbreekt in .env.')

        User = get_user_model()
        for data in DEMO_USERS:
            group = Group.objects.get(name=data['role'])
            user, created = User.objects.update_or_create(
                username=data['username'],
                defaults={
                    'first_name': data['first_name'],
                    'last_name': data['last_name'],
                    'is_staff': data['is_staff'],
                    'is_active': True,
                },
            )
            user.set_password(password)
            user.save()
            user.groups.set([group])

            action = 'aangemaakt' if created else 'bijgewerkt'
            self.stdout.write(f"{data['username']} ({data['role']}) {action}")

        headset, created = Product.objects.get_or_create(
            sku='DEMO-HS-01',
            defaults={
                'name': 'Stereoheadset', 'category': Product.Category.HEADSET,
                'compatibility': 'PC, PS5', 'price': '49.95',
            },
        )
        # Beginvoorraad hoort alleen bij de eerste aanleg van dit demoproduct.
        if created:
            for code, quantity in [('A-01', 10), ('A-02', 5)]:
                location, _ = Location.objects.get_or_create(code=code)
                Stock.objects.create(product=headset, location=location, on_hand=quantity)

        Product.objects.get_or_create(
            sku='DEMO-MS-01',
            defaults={
                'name': 'Gamingmuis', 'category': Product.Category.MOUSE,
                'compatibility': 'PC', 'price': '24.95', 'is_active': False,
            },
        )
        keyboard = self.product_with_stock(
            'DEMO-KB-01', 'Mechanisch toetsenbord', Product.Category.KEYBOARD, 'PC', '89.95', [('B-01', 30)],
        )
        # Minimumvoorraad boven de beginvoorraad, zodat het dashboard een lage-voorraadmelding toont.
        controller = self.product_with_stock(
            'DEMO-CT-01', 'Draadloze controller', Product.Category.CONTROLLER, 'PS5', '64.95', [('B-02', 3)], min_stock=5,
        )
        self.stdout.write('Demoproducten gereed.')

        sanne, _ = Customer.objects.get_or_create(
            name='Sanne de Vries',
            defaults={'type': Customer.Type.CONSUMER, 'email': 'sanne@example.com', 'address': 'Kerkstraat 1, Utrecht'},
        )
        gamehub, _ = Customer.objects.get_or_create(
            name='GameHub Rotterdam B.V.',
            defaults={
                'type': Customer.Type.BUSINESS, 'email': 'inkoop@gamehub.example.com',
                'phone': '010-1234567', 'address': 'Coolsingel 10, Rotterdam', 'credit_limit': '5000.00',
            },
        )
        self.stdout.write('Demoklanten gereed.')

        # Demo-orders alleen in een lege database, anders verandert elke run de voorraad opnieuw.
        if Order.objects.exists():
            self.stdout.write('Er zijn al orders; demo-orders overgeslagen.')
            return
        admin = User.objects.get(username='admin')
        medewerker = User.objects.get(username='medewerker')
        SHIPPED = [Order.Status.PROCESSING, Order.Status.SHIPPED]
        for customer, user, lines, steps in [
            # Voorbeeld uit het plan: drie headsets en één headset, beide verzonden -> 4 verkochte stuks.
            (sanne, medewerker, [(headset, 3)], SHIPPED),
            (gamehub, admin, [(headset, 1), (controller, 1)], SHIPPED),
            (gamehub, admin, [(keyboard, 5)], SHIPPED),
            (sanne, medewerker, [(keyboard, 1)], [Order.Status.PROCESSING]),
            (gamehub, medewerker, [(headset, 2)], []),
        ]:
            order = OrderService.create_order(customer, user, lines)
            for status in steps:
                order = OrderService.change_status(order, status)
        self.stdout.write('Demo-orders gereed.')

    @staticmethod
    def product_with_stock(sku, name, category, compatibility, price, stock, min_stock=0):
        product, created = Product.objects.get_or_create(
            sku=sku,
            defaults={
                'name': name, 'category': category, 'compatibility': compatibility,
                'price': price, 'min_stock': min_stock,
            },
        )
        if created:
            for code, quantity in stock:
                location, _ = Location.objects.get_or_create(code=code)
                Stock.objects.create(product=product, location=location, on_hand=quantity)
        return product
