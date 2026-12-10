from decimal import Decimal

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.test import TestCase

from accounts.roles import ADMIN, EMPLOYEE

from .models import Customer

LIST_URL = '/api/customers/'


def detail_url(customer):
    return f'{LIST_URL}{customer.pk}/'


class CustomerApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.customer = Customer.objects.create(
            type=Customer.Type.BUSINESS, name='GameHub', email='inkoop@gamehub.nl', credit_limit=Decimal('5000.00'),
        )

    def login_with_role(self, role):
        user = get_user_model().objects.create_user(username=role)
        user.groups.add(Group.objects.get(name=role))
        self.client.force_login(user)

    def test_user_without_role_is_refused(self):
        self.client.force_login(get_user_model().objects.create_user(username='zonder-rol'))

        self.assertEqual(self.client.get(LIST_URL).status_code, 403)

    def test_employee_does_not_see_credit_limit(self):
        self.login_with_role(EMPLOYEE)

        list_response = self.client.get(LIST_URL)
        detail_response = self.client.get(detail_url(self.customer))

        self.assertEqual(list_response.status_code, 200)
        self.assertNotIn('credit_limit', list_response.data[0])
        self.assertNotIn('credit_limit', detail_response.data)

    def test_employee_can_create_and_edit_contact_details(self):
        self.login_with_role(EMPLOYEE)

        created = self.client.post(LIST_URL, {'type': 'consumer', 'name': 'Sanne'}, content_type='application/json')
        edited = self.client.patch(detail_url(self.customer), {'phone': '010-1234567'}, content_type='application/json')

        self.assertEqual(created.status_code, 201)
        self.assertEqual(edited.status_code, 200)
        self.assertEqual(Customer.objects.get(pk=created.data['id']).credit_limit, Decimal('0.00'))
        self.customer.refresh_from_db()
        self.assertEqual(self.customer.phone, '010-1234567')

    def test_employee_cannot_send_credit_limit(self):
        self.login_with_role(EMPLOYEE)

        edited = self.client.patch(detail_url(self.customer), {'credit_limit': '1'}, content_type='application/json')
        created = self.client.post(
            LIST_URL, {'type': 'consumer', 'name': 'Sanne', 'credit_limit': '1'}, content_type='application/json',
        )

        self.assertEqual(edited.status_code, 403)
        self.assertNotIn('credit_limit', edited.data)
        self.assertEqual(created.status_code, 403)
        self.customer.refresh_from_db()
        self.assertEqual(self.customer.credit_limit, Decimal('5000.00'))
        self.assertFalse(Customer.objects.filter(name='Sanne').exists())

    def test_admin_can_view_and_change_credit_limit(self):
        self.login_with_role(ADMIN)

        self.assertEqual(self.client.get(detail_url(self.customer)).data['credit_limit'], '5000.00')
        response = self.client.patch(detail_url(self.customer), {'credit_limit': '750.50'}, content_type='application/json')

        self.assertEqual(response.status_code, 200)
        self.customer.refresh_from_db()
        self.assertEqual(self.customer.credit_limit, Decimal('750.50'))

    def test_credit_limit_cannot_be_negative(self):
        self.login_with_role(ADMIN)

        response = self.client.patch(detail_url(self.customer), {'credit_limit': '-1'}, content_type='application/json')

        self.assertEqual(response.status_code, 400)

    def test_search_on_name_and_email(self):
        Customer.objects.create(type=Customer.Type.CONSUMER, name='Sanne', email='sanne@example.com')
        self.login_with_role(EMPLOYEE)

        for term in ['sanne', 'example.com']:
            with self.subTest(term=term):
                names = [row['name'] for row in self.client.get(LIST_URL, {'search': term}).data]
                self.assertEqual(names, ['Sanne'])

    def test_customers_cannot_be_deleted(self):
        self.login_with_role(ADMIN)

        self.assertEqual(self.client.delete(detail_url(self.customer)).status_code, 405)
