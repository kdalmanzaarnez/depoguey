from django.contrib import admin

from .models import Customer


@admin.register(Customer)
class CustomerAdmin(admin.ModelAdmin):
    list_display = ['name', 'type', 'email', 'phone', 'credit_limit']
    list_filter = ['type']
    search_fields = ['name', 'email']
