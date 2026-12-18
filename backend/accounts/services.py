from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.db import transaction
from django.db.models import ProtectedError

from .roles import ADMIN, ALL_ROLES, ROLE_GROUPS


class LastAdminError(Exception):
    """Er moet altijd minstens één actieve admin overblijven."""


class AccountService:
    """Beheert accounts en rollen (US-16)."""

    @staticmethod
    @transaction.atomic
    def create_account(*, role: str, password: str, **fields):
        user = get_user_model().objects.create_user(password=password, **fields)
        AccountService._set_role(user, role)
        return user

    @staticmethod
    @transaction.atomic
    def update_account(user, *, role: str | None = None, password: str | None = None, **fields):
        AccountService._lock_admins()
        for name, value in fields.items():
            setattr(user, name, value)
        if password is not None:
            user.set_password(password)
            fields['password'] = user.password
        if fields:
            user.save(update_fields=list(fields))
        if role is not None:
            AccountService._set_role(user, role)
        AccountService._check_active_admin()
        return user

    @staticmethod
    @transaction.atomic
    def delete_or_deactivate(user) -> bool:
        """Verwijdert een ongebruikt account; een account met historie wordt gedeactiveerd.

        Geeft True terug als het account is verwijderd, en False als het is gedeactiveerd.
        """
        AccountService._lock_admins()
        try:
            with transaction.atomic():
                user.delete()
            deleted = True
        except ProtectedError:
            user.is_active = False
            user.save(update_fields=['is_active'])
            deleted = False
        AccountService._check_active_admin()
        return deleted

    @staticmethod
    def _set_role(user, role: str) -> None:
        user.groups.remove(*Group.objects.filter(name__in=ALL_ROLES))
        user.groups.add(Group.objects.get(name=ROLE_GROUPS[role]))

    @staticmethod
    def _lock_admins() -> None:
        # Twee admins die elkaar tegelijk deactiveren, komen zo na elkaar aan de beurt.
        Group.objects.select_for_update().get(name=ADMIN)

    @staticmethod
    def _check_active_admin() -> None:
        # Controle ná de wijziging: zonder actieve admin rolt de hele transactie terug.
        if not get_user_model().objects.filter(is_active=True, groups__name=ADMIN).exists():
            raise LastAdminError('Er moet minstens één actieve admin overblijven.')
