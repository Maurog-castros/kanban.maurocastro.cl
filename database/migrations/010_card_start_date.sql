-- Fecha de inicio indexable para la vista Gantt.
-- Columna generada desde card_detail.data.$.start: sin backfill ni sincronización en la aplicación.
ALTER TABLE card_detail
 ADD COLUMN IF NOT EXISTS start_date DATE AS (
  IF(JSON_VALUE(data,'$.start') REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}$',
     CAST(JSON_VALUE(data,'$.start') AS DATE), NULL)
 ) PERSISTENT,
 ADD INDEX IF NOT EXISTS card_detail_start_date_index (start_date);
