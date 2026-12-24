# Database design

The 29 tables in the specification, plus `vehicle_private` for internal cost and notes.
All use UUID keys and timestamps (the audit log is insert-only). Also `colours`.
Defined in `supabase/migrations/`, with access rules in the `security` file.

## Access

```mermaid
erDiagram
  roles ||--o{ profiles : has
  roles ||--o{ role_permissions : grants
  permissions ||--o{ role_permissions : in
  profiles ||--o{ audit_logs : performs
  profiles ||--o{ notifications : receives
```

## Inventory

```mermaid
erDiagram
  vehicle_brands ||--o{ vehicle_models : has
  vehicle_models ||--o{ vehicles : describes
  vehicle_categories ||--o{ vehicles : groups
  vehicle_body_types ||--o{ vehicles : shapes
  fuel_types ||--o{ vehicles : fuels
  transmission_types ||--o{ vehicles : drives
  drivetrain_types ||--o{ vehicles : drives
  vehicle_conditions ||--o{ vehicles : rates
  vehicles ||--o| vehicle_private : "staff only"
  vehicles ||--o{ vehicle_images : has
  vehicles ||--o{ vehicle_feature_assignments : has
  feature_categories ||--o{ vehicle_features : groups
  vehicle_features ||--o{ vehicle_feature_assignments : in
```

## Customers and sales

```mermaid
erDiagram
  customers ||--o{ enquiries : sends
  customers ||--o{ appointments : books
  customers ||--o{ reservations : holds
  customers ||--o{ sales : buys
  vehicles ||--o{ enquiries : about
  vehicles ||--o{ appointments : for
  vehicles ||--o{ reservations : reserved_by
  vehicles ||--o{ sales : sold_in
  profiles ||--o{ enquiries : assigned
  profiles ||--o{ appointments : assigned
  enquiries ||--o{ enquiry_activities : logs
  enquiries ||--o| reservations : converts_to
  reservations ||--o| sales : converts_to
  sales ||--o{ sale_payments : paid_by
```

## Content (standalone)

`testimonials`, `website_content`, `site_settings`.

## Key rules

- At most one open reservation per vehicle: partial unique index on `reservations(vehicle_id)`
  where status is pending, active or deposit_received.
- Sales are never hard-deleted. Vehicles are archived, not removed.
- Money is `numeric(14,2)` with a `GHS`/`USD` currency code.
