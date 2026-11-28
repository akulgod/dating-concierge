-- A profile name must have a visible character: Unicode spaces other than a plain space and
-- invisible format characters are refused (the server turns spaces into one plain space and drops
-- format characters before saving).
create or replace function public.profile_name_ok(n text) returns boolean
  language sql immutable security invoker set search_path = ''
  as $$ select coalesce(
    pg_catalog.char_length(n) between 1 and 30
    and n !~ '[[:cntrl:]<>]'
    and n !~* '(@|http|www\.)'
    and n !~ '[0-9]{7}'
    and n = pg_catalog.btrim(n, ' ')
    and pg_catalog.strpos(n, '  ') = 0
    and n !~ '[   -     　]'
    and n !~ '[­؀-؅؜۝܏࣢᠎​-‏‪-‮⁠-⁤⁦-⁯﻿￹-￻\U000110BD\U0001BCA0-\U0001BCA3\U0001D173-\U0001D17A\U000E0001\U000E0020-\U000E007F]',
    false) $$;
