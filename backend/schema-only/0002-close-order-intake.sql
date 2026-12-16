DO $close_order_intake$
BEGIN
  UPDATE public.service_settings SET value = false WHERE key = 'accepts_new_orders';
  IF (SELECT count(*) FROM public.service_settings
      WHERE key = 'accepts_new_orders' AND value IS FALSE) <> 1 THEN
    RAISE EXCEPTION 'Order intake must be closed after schema provisioning';
  END IF;
END
$close_order_intake$;
