from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.core.exceptions import ValidationError
from django.utils.translation import override
from rest_framework import serializers

from .roles import ROLE_GROUPS, get_role


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(trim_whitespace=False)


class UserSerializer(serializers.ModelSerializer):
    role = serializers.SerializerMethodField()

    class Meta:
        model = get_user_model()
        fields = ['id', 'username', 'first_name', 'last_name', 'role']

    def get_role(self, user):
        return get_role(user)


class AccountSerializer(UserSerializer):
    """Account zoals een admin het ziet bij Instellingen; het wachtwoord komt nooit terug."""

    class Meta(UserSerializer.Meta):
        fields = UserSerializer.Meta.fields + ['is_active']


class AccountWriteSerializer(serializers.ModelSerializer):
    role = serializers.ChoiceField(choices=list(ROLE_GROUPS))
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    class Meta:
        model = get_user_model()
        fields = ['username', 'first_name', 'last_name', 'role', 'is_active', 'password']
        # Eigen controle hieronder, met een Nederlandse foutmelding.
        extra_kwargs = {'username': {'validators': []}}

    def validate_username(self, value):
        try:
            UnicodeUsernameValidator()(value)
        except ValidationError as error:
            raise serializers.ValidationError(
                'Gebruik alleen letters, cijfers en de tekens @ . + - _ in de gebruikersnaam.',
            ) from error
        queryset = get_user_model().objects.filter(username__iexact=value)
        if self.instance is not None:
            queryset = queryset.exclude(pk=self.instance.pk)
        if queryset.exists():
            raise serializers.ValidationError('Er bestaat al een account met deze gebruikersnaam.')
        return value

    def validate(self, data):
        if 'password' in data:
            # Django vergelijkt het wachtwoord ook met de naam van de gebruiker.
            names = {
                name: data.get(name, getattr(self.instance, name, ''))
                for name in ('username', 'first_name', 'last_name')
            }
            with override('nl'):
                try:
                    validate_password(data['password'], get_user_model()(**names))
                except ValidationError as error:
                    messages = [
                        # Voor deze melding heeft Django geen Nederlandse vertaling.
                        f'Dit wachtwoord is te kort. Gebruik minstens {item.params["min_length"]} tekens.'
                        if item.code == 'password_too_short' else item.messages[0]
                        for item in error.error_list
                    ]
                    raise serializers.ValidationError({'password': messages}) from error
        return data
