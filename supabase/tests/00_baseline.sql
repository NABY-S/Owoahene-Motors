create temp table t (updated_at timestamptz default 'epoch', n int);
create trigger t_touch before update on t for each row execute function private.set_updated_at();
insert into t (n) values (1);
update t set n = 2;
do $$ begin
  assert (select updated_at > 'epoch' from t), 'updated_at was not refreshed';
end $$;
