-- Старые выдачи и запросы без ответа провайдера остаются неподтверждёнными.
ALTER TABLE otp_challenges
  ADD COLUMN delivery text CHECK (delivery IN ('sent', 'test'));
