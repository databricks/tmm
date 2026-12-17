-- Copy the 16 simulated sample tables into ridge_shore_demo.hospitality (writable, ours).
-- Task parameter :catalog and :source_schema come from the job; names are literal in the statements for DEEP CLONE.
CREATE OR REPLACE TABLE IDENTIFIER(:catalog || '.' || :source_schema || '.amenities') DEEP CLONE samples.wanderbricks.amenities;
CREATE OR REPLACE TABLE IDENTIFIER(:catalog || '.' || :source_schema || '.booking_updates') DEEP CLONE samples.wanderbricks.booking_updates;
CREATE OR REPLACE TABLE IDENTIFIER(:catalog || '.' || :source_schema || '.bookings') DEEP CLONE samples.wanderbricks.bookings;
CREATE OR REPLACE TABLE IDENTIFIER(:catalog || '.' || :source_schema || '.clickstream') DEEP CLONE samples.wanderbricks.clickstream;
CREATE OR REPLACE TABLE IDENTIFIER(:catalog || '.' || :source_schema || '.countries') DEEP CLONE samples.wanderbricks.countries;
CREATE OR REPLACE TABLE IDENTIFIER(:catalog || '.' || :source_schema || '.customer_support_logs') DEEP CLONE samples.wanderbricks.customer_support_logs;
CREATE OR REPLACE TABLE IDENTIFIER(:catalog || '.' || :source_schema || '.destinations') DEEP CLONE samples.wanderbricks.destinations;
CREATE OR REPLACE TABLE IDENTIFIER(:catalog || '.' || :source_schema || '.employees') DEEP CLONE samples.wanderbricks.employees;
CREATE OR REPLACE TABLE IDENTIFIER(:catalog || '.' || :source_schema || '.hosts') DEEP CLONE samples.wanderbricks.hosts;
CREATE OR REPLACE TABLE IDENTIFIER(:catalog || '.' || :source_schema || '.page_views') DEEP CLONE samples.wanderbricks.page_views;
CREATE OR REPLACE TABLE IDENTIFIER(:catalog || '.' || :source_schema || '.payments') DEEP CLONE samples.wanderbricks.payments;
CREATE OR REPLACE TABLE IDENTIFIER(:catalog || '.' || :source_schema || '.properties') DEEP CLONE samples.wanderbricks.properties;
CREATE OR REPLACE TABLE IDENTIFIER(:catalog || '.' || :source_schema || '.property_amenities') DEEP CLONE samples.wanderbricks.property_amenities;
CREATE OR REPLACE TABLE IDENTIFIER(:catalog || '.' || :source_schema || '.property_images') DEEP CLONE samples.wanderbricks.property_images;
CREATE OR REPLACE TABLE IDENTIFIER(:catalog || '.' || :source_schema || '.reviews') DEEP CLONE samples.wanderbricks.reviews;
CREATE OR REPLACE TABLE IDENTIFIER(:catalog || '.' || :source_schema || '.users') DEEP CLONE samples.wanderbricks.users;
