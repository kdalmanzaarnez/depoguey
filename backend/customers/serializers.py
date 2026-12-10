from rest_framework import serializers

from .models import Customer


class CustomerSerializer(serializers.ModelSerializer):

    class Meta:
        model = Customer
        fields = ['id', 'type', 'name', 'email', 'phone', 'address']


class AdminCustomerSerializer(CustomerSerializer):

    class Meta(CustomerSerializer.Meta):
        fields = CustomerSerializer.Meta.fields + ['credit_limit']
