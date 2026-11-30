-- Replace BOTH email placeholders before running. Run as administrator in SQL Editor.
-- This intentionally fails unless both distinct accounts exist.
do $$
declare
 a uuid; b uuid; f uuid;
begin
 select id into a from auth.users where lower(email)=lower('sjoosung@naver.com');
 select id into b from auth.users where lower(email)=lower('dlswnl814@daum.net');
 if a is null or b is null or a=b then raise exception 'Two distinct existing accounts required'; end if;
 if exists(select 1 from public.family_access where user_id in(a,b)) then raise exception 'At least one account already belongs to a family; inspect existing membership first'; end if;
 insert into public.families(name) values('우리 가족') returning id into f;
 insert into public.family_access(family_id,user_id) values(f,a),(f,b);
 insert into public.family_profiles(family_id) values(f);
end $$;
