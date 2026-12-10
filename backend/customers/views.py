from rest_framework.exceptions import PermissionDenied
from rest_framework.filters import SearchFilter
from rest_framework.generics import ListCreateAPIView, RetrieveUpdateAPIView

from accounts.permissions import HasWmsRole
from accounts.roles import get_role

from .models import Customer
from .serializers import AdminCustomerSerializer, CustomerSerializer

SENSITIVE_FIELDS = {'credit_limit'}


class CustomerViewMixin:
    permission_classes = [HasWmsRole]
    queryset = Customer.objects.all()

    def is_admin(self):
        return get_role(self.request.user) == 'admin'

    def get_serializer_class(self):
        return AdminCustomerSerializer if self.is_admin() else CustomerSerializer

    def check_sensitive_fields(self):
        # Zonder deze check negeert de serializer het veld stil; het plan vraagt om een weigering.
        if not self.is_admin() and SENSITIVE_FIELDS & set(self.request.data):
            raise PermissionDenied('Alleen een admin mag de kredietlimiet zien of wijzigen.')


class CustomerListView(CustomerViewMixin, ListCreateAPIView):
    filter_backends = [SearchFilter]
    search_fields = ['name', 'email']

    def create(self, request, *args, **kwargs):
        self.check_sensitive_fields()
        return super().create(request, *args, **kwargs)


class CustomerDetailView(CustomerViewMixin, RetrieveUpdateAPIView):
    # Klanten worden niet verwijderd en het plan noemt alleen PATCH.
    http_method_names = ['get', 'patch', 'head', 'options']

    def update(self, request, *args, **kwargs):
        self.check_sensitive_fields()
        return super().update(request, *args, **kwargs)
