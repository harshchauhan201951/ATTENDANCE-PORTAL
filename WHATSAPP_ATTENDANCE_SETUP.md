# WhatsApp attendance alerts

The attendance page now requests a WhatsApp alert when a student's attendance changes to **Absent**, including bulk attendance marking. Delivery uses the Meta WhatsApp Cloud API and an approved message template. A unique student/date record prevents repeat alerts; failed deliveries can retry when attendance is marked absent again.

## One-time setup

1. Apply `database/migrations/20261203_whatsapp_attendance_notifications.sql` to the RACER Academy Supabase project.
2. In Meta WhatsApp Manager, create and get approval for a template named for the value of `WHATSAPP_ATTENDANCE_TEMPLATE`. Use three body variables in this order:
   - `{{1}}`: student name
   - `{{2}}`: attendance date (`YYYY-MM-DD`)
   - `{{3}}`: academy name (`RACER ACADEMY`)
3. Configure these server-side environment variables in local and production deployments:

```env
WHATSAPP_ACCESS_TOKEN=...
WHATSAPP_PHONE_NUMBER_ID=...
WHATSAPP_ATTENDANCE_TEMPLATE=racer_student_absent
WHATSAPP_ATTENDANCE_LANGUAGE=hi
WHATSAPP_API_VERSION=v23.0
```

The recipient is the first valid number found in this order: father mobile, father phone, mother mobile, mother phone. Indian 10-digit numbers are sent with country code `91`. Parent/guardian WhatsApp opt-in is required before sending.
