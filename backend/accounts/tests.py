from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.db import connection
from django.test import TestCase, TransactionTestCase
from rest_framework.response import Response
from rest_framework.test import APIClient, APIRequestFactory, force_authenticate
from rest_framework.views import APIView

from customers.models import Customer
from orders.models import Order

from .permissions import IsAdminRole
from .roles import ADMIN, ALL_ROLES, EMPLOYEE, get_role
from .services import AccountService, LastAdminError
from .views import INVALID_LOGIN_MESSAGE

PASSWORD = 'test-wachtwoord-123'

LOGIN_URL = '/api/auth/login/'
LOGOUT_URL = '/api/auth/logout/'
ME_URL = '/api/auth/me/'
CSRF_URL = '/api/auth/csrf/'


def create_user(username, role=None, **extra):
    user = get_user_model().objects.create_user(username, password=PASSWORD, **extra)
    if role:
        user.groups.add(Group.objects.get(name=role))
    return user


class AuthEndpointTests(TestCase):

    def setUp(self):
        self.client = APIClient()
        self.employee = create_user('medewerker', EMPLOYEE)
        self.admin = create_user('admin', ADMIN)

    def login(self, username, password=PASSWORD):
        return self.client.post(LOGIN_URL, {'username': username, 'password': password}, format='json')

    def test_login_returns_user_with_role(self):
        response = self.login('medewerker')

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['username'], 'medewerker')
        self.assertEqual(response.data['role'], 'employee')

    def test_login_with_wrong_password_gives_generic_message(self):
        response = self.login('medewerker', 'fout')

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data['detail'], INVALID_LOGIN_MESSAGE)

    def test_login_with_unknown_user_gives_same_message(self):
        response = self.login('bestaat-niet')

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data['detail'], INVALID_LOGIN_MESSAGE)

    def test_inactive_user_cannot_login(self):
        create_user('oud-account', EMPLOYEE, is_active=False)

        response = self.login('oud-account')

        self.assertEqual(response.status_code, 400)

    def test_me_requires_login(self):
        response = self.client.get(ME_URL)

        self.assertEqual(response.status_code, 403)

    def test_me_returns_admin_role(self):
        self.login('admin')

        response = self.client.get(ME_URL)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['role'], 'admin')

    def test_logout_ends_session(self):
        self.login('medewerker')

        logout_response = self.client.post(LOGOUT_URL)
        me_response = self.client.get(ME_URL)

        self.assertEqual(logout_response.status_code, 204)
        self.assertEqual(me_response.status_code, 403)


class CsrfTests(TestCase):

    def setUp(self):
        self.client = APIClient(enforce_csrf_checks=True)
        create_user('medewerker', EMPLOYEE)

    def test_login_without_csrf_token_is_refused(self):
        response = self.client.post(LOGIN_URL, {'username': 'medewerker', 'password': PASSWORD}, format='json')

        self.assertEqual(response.status_code, 403)

    def test_login_with_csrf_token_succeeds(self):
        self.client.get(CSRF_URL)
        token = self.client.cookies['csrftoken'].value

        response = self.client.post(
            LOGIN_URL,
            {'username': 'medewerker', 'password': PASSWORD},
            format='json',
            HTTP_X_CSRFTOKEN=token,
        )

        self.assertEqual(response.status_code, 200)


class AdminOnlyView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        return Response({'ok': True})


class RoleTests(TestCase):

    def setUp(self):
        self.factory = APIRequestFactory()

    def call_admin_view(self, user):
        request = self.factory.get('/admin-only/')
        force_authenticate(request, user=user)
        return AdminOnlyView.as_view()(request)

    def test_employee_is_refused_on_admin_action(self):
        response = self.call_admin_view(create_user('medewerker', EMPLOYEE))

        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.data['detail'], IsAdminRole.message)

    def test_admin_is_allowed_on_admin_action(self):
        response = self.call_admin_view(create_user('admin', ADMIN))

        self.assertEqual(response.status_code, 200)

    def test_user_without_group_has_no_role(self):
        self.assertIsNone(get_role(create_user('zonder-rol')))

    def test_admin_wins_when_user_has_both_roles(self):
        user = create_user('beide', EMPLOYEE)
        user.groups.add(Group.objects.get(name=ADMIN))

        self.assertEqual(get_role(user), 'admin')


class AccountManagementTests(TestCase):
    """Accounts en rollen beheren (US-16)."""

    list_url = '/api/settings/users/'

    def setUp(self):
        self.client = APIClient()
        self.admin = create_user('admin', ADMIN)
        self.employee = create_user('medewerker', EMPLOYEE)
        self.client.force_login(self.admin)

    def url(self, user):
        return f'{self.list_url}{user.pk}/'

    def payload(self, **overrides):
        return {
            'username': 'nieuw', 'first_name': 'Noor', 'last_name': 'Bakker',
            'role': 'employee', 'password': PASSWORD, **overrides,
        }

    def add_history(self, user):
        customer = Customer.objects.create(type=Customer.Type.CONSUMER, name='Sanne')
        Order.objects.create(customer=customer, created_by=user)

    def test_admin_can_list_accounts_without_passwords_or_superusers(self):
        get_user_model().objects.create_superuser('root', password=PASSWORD)

        response = self.client.get(self.list_url)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            [(row['username'], row['role'], row['is_active']) for row in response.json()],
            [('admin', 'admin', True), ('medewerker', 'employee', True)],
        )
        self.assertNotIn('password', response.json()[0])

    def test_new_account_can_login_with_its_role(self):
        response = self.client.post(self.list_url, self.payload(role='admin'), format='json')

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()['role'], 'admin')
        self.assertNotIn('password', response.json())
        login = APIClient().post(LOGIN_URL, {'username': 'nieuw', 'password': PASSWORD}, format='json')
        self.assertEqual((login.status_code, login.json()['role']), (200, 'admin'))

    def test_invalid_input_returns_field_errors(self):
        cases = [
            ({'username': 'Medewerker'}, 'username'),
            ({'username': 'met spatie'}, 'username'),
            ({'role': 'baas'}, 'role'),
            ({'password': '12345'}, 'password'),
            ({'username': 'noorbakker', 'password': 'noorbakker'}, 'password'),
        ]
        for overrides, field in cases:
            with self.subTest(overrides=overrides):
                response = self.client.post(self.list_url, self.payload(**overrides), format='json')
                self.assertEqual(response.status_code, 400)
                self.assertIn(field, response.json())
        for field in ('username', 'role', 'password'):
            with self.subTest(missing=field):
                data = self.payload()
                del data[field]
                self.assertIn(field, self.client.post(self.list_url, data, format='json').json())
        self.assertEqual(get_user_model().objects.count(), 2)

    def test_password_errors_are_dutch(self):
        response = self.client.post(self.list_url, self.payload(password='12345'), format='json')

        self.assertEqual(response.json()['password'], [
            'Dit wachtwoord is te kort. Gebruik minstens 8 tekens.',
            'Dit wachtwoord is te algemeen.',
            'Dit wachtwoord bevat alleen cijfers.',
        ])

    def test_admin_can_update_account_and_role(self):
        response = self.client.patch(
            self.url(self.employee), {'first_name': 'Mila', 'role': 'admin'}, format='json',
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual((response.json()['first_name'], response.json()['role']), ('Mila', 'admin'))
        self.employee.refresh_from_db()
        self.assertEqual([group.name for group in self.employee.groups.all()], [ADMIN])
        self.assertTrue(self.employee.check_password(PASSWORD))

    def test_changing_own_password_keeps_session(self):
        response = self.client.patch(self.url(self.admin), {'password': 'ander-wachtwoord-9'}, format='json')

        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get(ME_URL).status_code, 200)
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.check_password('ander-wachtwoord-9'))

    def test_deactivated_account_loses_access_immediately(self):
        other = APIClient()
        other.force_login(self.employee)
        self.assertEqual(other.get(ME_URL).status_code, 200)

        self.client.patch(self.url(self.employee), {'is_active': False}, format='json')

        self.assertEqual(other.get(ME_URL).status_code, 403)

    def test_unused_account_is_deleted(self):
        response = self.client.delete(self.url(self.employee))

        self.assertEqual(response.status_code, 204)
        self.assertFalse(get_user_model().objects.filter(username='medewerker').exists())

    def test_account_with_history_is_deactivated(self):
        self.add_history(self.employee)

        response = self.client.delete(self.url(self.employee))

        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()['is_active'])
        self.assertIn('gedeactiveerd', response.json()['detail'])
        self.assertEqual(Order.objects.get().created_by, self.employee)

    def test_last_active_admin_is_protected(self):
        create_user('oud-admin', ADMIN, is_active=False)
        self.add_history(self.admin)
        actions = {
            'rol': lambda: self.client.patch(self.url(self.admin), {'role': 'employee'}, format='json'),
            'deactiveren': lambda: self.client.patch(self.url(self.admin), {'is_active': False}, format='json'),
            'verwijderen': lambda: self.client.delete(self.url(self.admin)),
        }
        for name, action in actions.items():
            with self.subTest(action=name):
                response = action()
                self.assertEqual(response.status_code, 400)
                self.assertIn('minstens één actieve admin', response.json()['detail'])
                self.admin.refresh_from_db()
                self.assertTrue(self.admin.is_active)
                self.assertEqual(get_role(self.admin), 'admin')

    def test_unused_last_admin_cannot_be_deleted(self):
        self.assertEqual(self.client.delete(self.url(self.admin)).status_code, 400)
        self.assertTrue(get_user_model().objects.filter(pk=self.admin.pk).exists())

    def test_superuser_cannot_be_changed(self):
        root = get_user_model().objects.create_superuser('root', password=PASSWORD)

        response = self.client.patch(self.url(root), {'password': 'overgenomen-123'}, format='json')

        self.assertEqual(response.status_code, 404)
        self.assertEqual(self.client.delete(self.url(root)).status_code, 404)

    def test_employee_and_anonymous_are_denied(self):
        employee = APIClient()
        employee.force_login(self.employee)
        for name, client in (('medewerker', employee), ('anoniem', APIClient())):
            with self.subTest(user=name):
                self.assertEqual(client.get(self.list_url).status_code, 403)
                self.assertEqual(client.post(self.list_url, self.payload(), format='json').status_code, 403)
                self.assertEqual(
                    client.patch(self.url(self.employee), {'role': 'admin'}, format='json').status_code, 403,
                )
                self.assertEqual(client.delete(self.url(self.admin)).status_code, 403)
        self.assertEqual(get_role(get_user_model().objects.get(pk=self.employee.pk)), 'employee')


class LastAdminRaceTests(TransactionTestCase):
    """Twee admins die elkaar tegelijk deactiveren: precies één blijft over."""

    def test_one_admin_remains(self):
        for role in ALL_ROLES:
            Group.objects.get_or_create(name=role)
        users = [create_user('admin-a', ADMIN), create_user('admin-b', ADMIN)]
        barrier = Barrier(2)

        def deactivate(user):
            try:
                barrier.wait(timeout=10)
                AccountService.update_account(user, is_active=False)
                return 'gelukt'
            except LastAdminError:
                return 'geweigerd'
            finally:
                connection.close()

        with ThreadPoolExecutor(max_workers=2) as executor:
            results = sorted(executor.map(deactivate, users))

        self.assertEqual(results, ['gelukt', 'geweigerd'])
        self.assertEqual(get_user_model().objects.filter(is_active=True).count(), 1)
