# /admin/inventory/count (staff)
Månadsinventering: en rad per aktivt vin med räknade förseglade flaskor och öppnat (¼, ½, ¾ av flaskan + cl).
Utkastet sparas i localStorage per datum. Bara ifyllda rader skickas med `rpc('submit_inventory_count')`.
Ägaren ser tidigare inventeringar med avvikelse i kronor (`inventory_counts`, bara admin enligt RLS).
