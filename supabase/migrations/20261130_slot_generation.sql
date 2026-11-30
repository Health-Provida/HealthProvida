-- ============================================================
-- HealthProvida — Recurring Appointment Slot Generation
-- Task 2.13: Auto-generate 30-minute appointment slots from
-- clinic_operating_hours for upcoming days.
-- ============================================================

-- Ensure unique index exists for idempotent ON CONFLICT inserts
CREATE UNIQUE INDEX IF NOT EXISTS uq_appointment_slots_clinic_date_time
  ON appointment_slots (clinic_id, slot_date, slot_time);

-- Generate 30-minute appointment slots for a single clinic over the next p_days_ahead days
CREATE OR REPLACE FUNCTION generate_clinic_slots(
  p_clinic_id BIGINT,
  p_days_ahead INT DEFAULT 14
) RETURNS INT AS $$
DECLARE
  v_day_name TEXT;
  v_target_date DATE;
  v_open_time TIME;
  v_close_time TIME;
  v_slot_time TIME;
  v_next_time TIME;
  v_inserted INT := 0;
  v_day_names TEXT[] := ARRAY['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
BEGIN
  IF p_clinic_id IS NULL OR p_days_ahead IS NULL OR p_days_ahead <= 0 THEN
    RETURN 0;
  END IF;

  FOR i IN 0..(p_days_ahead - 1) LOOP
    v_target_date := CURRENT_DATE + i;
    v_day_name := v_day_names[EXTRACT(DOW FROM v_target_date)::INT + 1];

    -- Look up operating hours for this day (cast day::TEXT for compatibility with day_of_week enum)
    SELECT open_time, close_time
      INTO v_open_time, v_close_time
      FROM clinic_operating_hours
     WHERE clinic_id = p_clinic_id
       AND day::TEXT = v_day_name
       AND is_open = true
       AND open_time IS NOT NULL
       AND close_time IS NOT NULL;

    IF FOUND THEN
      v_slot_time := v_open_time;
      WHILE v_slot_time < v_close_time LOOP
        INSERT INTO appointment_slots (clinic_id, slot_date, slot_time, is_booked, duration_minutes)
        VALUES (p_clinic_id, v_target_date, v_slot_time, false, 30)
        ON CONFLICT (clinic_id, slot_date, slot_time) DO NOTHING;

        IF FOUND THEN
          v_inserted := v_inserted + 1;
        END IF;

        v_next_time := v_slot_time + INTERVAL '30 minutes';
        -- Guard against TIME midnight wraparound (e.g. 23:30 + 30 min = 00:00)
        EXIT WHEN v_next_time <= v_slot_time;
        v_slot_time := v_next_time;
      END LOOP;
    END IF;
  END LOOP;

  RETURN v_inserted;
END;
$$ LANGUAGE plpgsql;

-- Convenience function to generate slots for all active clinics
CREATE OR REPLACE FUNCTION generate_all_clinic_slots(p_days_ahead INT DEFAULT 14)
RETURNS TABLE(clinic_id BIGINT, slots_created INT) AS $$
BEGIN
  RETURN QUERY
  SELECT c.id, generate_clinic_slots(c.id, p_days_ahead)
    FROM clinics c
   WHERE c.is_active = true;
END;
$$ LANGUAGE plpgsql;

-- To auto-generate slots daily via pg_cron (run in Supabase SQL editor):
-- SELECT cron.schedule('generate-daily-slots', '0 2 * * *', 'SELECT generate_all_clinic_slots(14)');
