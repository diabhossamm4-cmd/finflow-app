BEGIN;

-- Retire any outstanding challenge that was previously disclosed in an in-app notification.
UPDATE email_verification_challenges AS challenge
SET used = true
FROM notifications AS notification
WHERE notification.user_id = challenge.user_id
  AND notification.event_key = 'email_code_' || challenge.id::text
  AND notification.metadata->>'channel' = 'simulated_delivery'
  AND challenge.used = false;

DELETE FROM notifications
WHERE event_key LIKE 'email\_code\_%' ESCAPE '\'
  AND metadata->>'channel' = 'simulated_delivery';

COMMIT;
