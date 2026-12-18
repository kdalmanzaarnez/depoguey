from django.contrib.auth import authenticate, get_user_model, login, logout, update_session_auth_hash
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from rest_framework import status
from rest_framework.generics import ListCreateAPIView, RetrieveUpdateDestroyAPIView
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .permissions import IsAdminRole
from .serializers import AccountSerializer, AccountWriteSerializer, LoginSerializer, UserSerializer
from .services import AccountService, LastAdminError

INVALID_LOGIN_MESSAGE = 'Ongeldige gebruikersnaam of wachtwoord.'


@method_decorator(ensure_csrf_cookie, name='dispatch')
class CsrfView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        return Response({'detail': 'CSRF-cookie gezet.'})


# DRF controleert CSRF alleen voor ingelogde gebruikers, daarom hier expliciet.
@method_decorator(csrf_protect, name='dispatch')
class LoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = authenticate(
            request,
            username=serializer.validated_data['username'],
            password=serializer.validated_data['password'],
        )
        if user is None:
            return Response(
                {'detail': INVALID_LOGIN_MESSAGE},
                status=status.HTTP_400_BAD_REQUEST,
            )

        login(request, user)
        return Response(UserSerializer(user).data)


class MeView(APIView):

    def get(self, request):
        return Response(UserSerializer(request.user).data)


class LogoutView(APIView):

    def post(self, request):
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class AccountMixin:
    """US-16: accounts beheren, alleen voor admins."""

    permission_classes = [IsAdminRole]
    serializer_class = AccountSerializer
    # Superusers beheer je alleen via Django zelf, zodat een WMS-admin zo'n account niet kan overnemen.
    queryset = get_user_model().objects.filter(is_superuser=False).prefetch_related('groups').order_by('username')


class AccountListView(AccountMixin, ListCreateAPIView):

    def create(self, request, *args, **kwargs):
        serializer = AccountWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = AccountService.create_account(**serializer.validated_data)
        return Response(AccountSerializer(user).data, status=status.HTTP_201_CREATED)


class AccountDetailView(AccountMixin, RetrieveUpdateDestroyAPIView):
    http_method_names = ['get', 'patch', 'delete', 'head', 'options']

    def update(self, request, *args, **kwargs):
        user = self.get_object()
        serializer = AccountWriteSerializer(user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        try:
            user = AccountService.update_account(user, **serializer.validated_data)
        except LastAdminError as error:
            return Response({'detail': str(error)}, status=status.HTTP_400_BAD_REQUEST)
        if user == request.user and 'password' in serializer.validated_data:
            # Wie het eigen wachtwoord wijzigt, blijft ingelogd.
            update_session_auth_hash(request, user)
        return Response(AccountSerializer(user).data)

    def destroy(self, request, *args, **kwargs):
        user = self.get_object()
        try:
            if AccountService.delete_or_deactivate(user):
                return Response(status=status.HTTP_204_NO_CONTENT)
        except LastAdminError as error:
            return Response({'detail': str(error)}, status=status.HTTP_400_BAD_REQUEST)
        data = AccountSerializer(user).data
        data['detail'] = 'Dit account heeft een geschiedenis en is daarom gedeactiveerd.'
        return Response(data)
