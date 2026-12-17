-- Ridge & Shore Stays rebrand of the cloned copy (never touches samples.*).
UPDATE IDENTIFIER(:catalog || '.' || :source_schema || '.page_views')
  SET page_url = replace(page_url, 'https://wanderbricks.com/', 'https://ridgeandshore.example/')
  WHERE page_url LIKE 'https://wanderbricks.com/%';
UPDATE IDENTIFIER(:catalog || '.' || :source_schema || '.property_images')
  SET url = replace(url, 'https://wanderbricks-images.com/', 'https://images.ridgeandshore.example/')
  WHERE url LIKE 'https://wanderbricks-images.com/%';
