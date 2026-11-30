-- Ranks are now Bronze, Silver and Gold (were Pine, Oak, Walnut, Ebony, Gold Leaf).
alter table public.profiles alter column rank set default 'Bronze';
update public.profiles set rank = case rank
  when 'Pine' then 'Bronze'
  when 'Oak' then 'Bronze'
  when 'Walnut' then 'Silver'
  when 'Ebony' then 'Silver'
  when 'Gold Leaf' then 'Gold'
  else rank
end
where rank in ('Pine', 'Oak', 'Walnut', 'Ebony', 'Gold Leaf');
