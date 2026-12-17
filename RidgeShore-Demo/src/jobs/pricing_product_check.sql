-- SQL task: read the pricing data product after the pipeline refreshed it. Fails if it is empty.
SELECT
  count(*) AS property_months,
  max(stay_month) AS latest_stay_month,
  assert_true(count(*) > 0, 'dp_property_price_performance is empty') AS non_empty
FROM IDENTIFIER(:catalog || '.' || :schema || '.dp_property_price_performance');
