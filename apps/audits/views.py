from decimal import Decimal, InvalidOperation
from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.db.models import Subquery
from django.shortcuts import render, redirect, get_object_or_404
from .models import Establishment, Audit, AuditPhoto, AuditVerification
from django.views.decorators.http import require_POST

ALLOWED_CATEGORIES = {
    'Mall / Commercial', 'Food & Cafe', 'Healthcare', 'Education',
    'Government / Civic', 'Transit / Terminal', 'Public Space',
}

PH_LAT_RANGE = (Decimal('4.5'), Decimal('21.5'))
PH_LNG_RANGE = (Decimal('116.0'), Decimal('127.0'))

def audit_list_view(request):
    """Displays all submitted audits (JOIN) and audited establishments (SUBQUERY)."""
    # 1. SQL INNER JOIN: Retrieve audits with related establishment and user records
    audits = Audit.objects.select_related(
        'establishment',
        'submitted_by_user'
    ).all().order_by('-created_at')

    # 2. SQL SUBQUERY: Inner query gets establishment IDs that have at least one audit
    audited_establishment_ids = Audit.objects.values('establishment_id')

    # Outer query filters establishments matching the inner query IDs
    establishments = Establishment.objects.filter(
        establishment_id__in=Subquery(audited_establishment_ids)
    ).order_by('name')

    # print("\n=== GENERATED JOIN SQL ===")
    # print(audits.query)
    # print("\n=== GENERATED SUBQUERY SQL ===")
    # print(establishments.query)

    return render(request, 'audits/audit_list.html', {
        'audits': audits,
        'establishments': establishments
    })


def audit_detail_view(request, audit_id):
    """Displays specific accessibility details, photos, and verifications for an audit."""
    audit = get_object_or_404(
        Audit.objects.select_related('establishment', 'submitted_by_user'),
        audit_id=audit_id
    )
    photos = audit.photos.all()
    verifications = audit.verifications.select_related('user').all()

    return render(request, 'audits/audit_detail.html', {
        'audit': audit,
        'photos': photos,
        'verifications': verifications
    })


@login_required
def create_audit_view(request):
    """Allows an authenticated user to pin any location via Leaflet and submit an audit."""
    if request.method == 'POST':
        name = request.POST.get('name', '').strip()
        category = request.POST.get('category', '').strip()
        address_text = request.POST.get('address_text', '').strip()
        raw_lat = request.POST.get('latitude', '').strip()
        raw_lng = request.POST.get('longitude', '').strip()

        if not (name and category and address_text and raw_lat and raw_lng):
            messages.error(request, 'Please drop a pin on the map and fill in all required fields.')
            return render(request, 'audits/create_audit.html')

        if category not in ALLOWED_CATEGORIES:
            messages.error(request, 'Please choose a valid category.')
            return render(request, 'audits/create_audit.html')

        try:
            lat = Decimal(raw_lat).quantize(Decimal('0.000001'))
            lng = Decimal(raw_lng).quantize(Decimal('0.000001'))
        except InvalidOperation:
            messages.error(request, 'Invalid map coordinates. Please select a point on the map.')
            return render(request, 'audits/create_audit.html')

        if not (lat.is_finite() and lng.is_finite()
                and PH_LAT_RANGE[0] <= lat <= PH_LAT_RANGE[1]
                and PH_LNG_RANGE[0] <= lng <= PH_LNG_RANGE[1]):
            messages.error(request, 'The pinned location must be within the Philippines.')
            return render(request, 'audits/create_audit.html')

        # Reuse an existing establishment only if BOTH the name and the pin (~15 m) match
        tolerance = Decimal('0.000150')
        establishment = Establishment.objects.filter(
            name__iexact=name,
            latitude__range=(lat - tolerance, lat + tolerance),
            longitude__range=(lng - tolerance, lng + tolerance),
        ).first()

        if not establishment:
            establishment = Establishment.objects.create(
                name=name,
                category=category,
                address_text=address_text,
                latitude=lat,
                longitude=lng,
                added_by_user=request.user,
            )

        # Checkboxes return 'on' if checked, None if unchecked
        new_audit = Audit.objects.create(
            establishment=establishment,
            submitted_by_user=request.user,
            has_ramp_step_free=bool(request.POST.get('has_ramp_step_free')),
            has_wide_door=bool(request.POST.get('has_wide_door')),
            has_elevator=bool(request.POST.get('has_elevator')),
            has_accessible_restroom=bool(request.POST.get('has_accessible_restroom')),
            has_tactical_signage=bool(request.POST.get('has_tactical_signage')),
            status=False
        )

        # Optional photo link upload
        photo_url = request.POST.get('image_url', '').strip()
        if photo_url:
            AuditPhoto.objects.create(
                audit=new_audit,
                image_url=photo_url
            )

        return redirect('audit_detail', audit_id=new_audit.audit_id)

    return render(request, 'audits/create_audit.html')


@login_required
@require_POST
def verify_audit_view(request, audit_id):
    """Records an upvote, confirmation, or review action from another user."""
    audit = get_object_or_404(Audit, audit_id=audit_id)
    action_type = request.POST.get('action', 'verified')
    if action_type in {'verified', 'upvote', 'flagged'}:
        AuditVerification.objects.create(
            audit=audit,
            user=request.user,
            action=action_type,
        )
    return redirect('audit_detail', audit_id=audit.audit_id)