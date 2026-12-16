-- Run only after the app that reads invite_codes is live.
alter table courses drop column if exists invite_code;
