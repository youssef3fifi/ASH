-- Search: a three-letter word may also be one letter short of a four-letter
-- word with the same first letter («ميه» finds «مياه»). Mirrors src/lib/search.ts.
create or replace function ash_private.search_score(term text, target text)
returns real language plpgsql immutable parallel safe set search_path = ''
as $$
declare
  hay text := ash_private.search_fold(target);
  words text[];
  word text;
  candidate text;
  allowed int;
  best real;
  total real := 0;
  counted int := 0;
begin
  words := array(select piece from regexp_split_to_table(hay, '[\s\-_/.,()،+]+') as piece where piece <> '');
  for word in select piece from regexp_split_to_table(ash_private.search_fold(term), '\s+') as piece
      where piece <> '' loop
    counted := counted + 1;
    best := 0;
    if position(word in hay) > 0 then
      best := 2;
      foreach candidate in array words loop
        if starts_with(candidate, word) then best := 3; exit; end if;
      end loop;
    elsif length(word) >= 4 and word ~ '[^0-9]' then
      allowed := case when length(word) >= 7 then 2 else 1 end;
      foreach candidate in array words loop
        if least(extensions.levenshtein(word, candidate),
            extensions.levenshtein(word, left(candidate, length(word)))) <= allowed then
          best := 1;
          exit;
        end if;
      end loop;
    elsif length(word) = 3 and word ~ '[^0-9]' then
      foreach candidate in array words loop
        if length(candidate) = 4 and left(candidate, 1) = left(word, 1)
            and extensions.levenshtein(word, candidate) = 1 then
          best := 1;
          exit;
        end if;
      end loop;
    end if;
    if best = 0 then return 0; end if;
    total := total + best;
  end loop;
  if counted = 0 then return 0; end if;
  return total / counted;
end;
$$;
