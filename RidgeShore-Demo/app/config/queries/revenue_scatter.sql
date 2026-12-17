-- Price against guest rating per property: base price from properties, rating from the (not deleted) reviews.
SELECT p.property_id, p.title,
       round(p.base_price) AS price,
       round(avg(r.rating), 2) AS rating,
       count(*) AS reviews
FROM ridge_shore_demo.hospitality.properties p
JOIN ridge_shore_demo.hospitality.reviews r ON r.property_id = p.property_id AND NOT r.is_deleted
GROUP BY p.property_id, p.title, p.base_price
HAVING count(*) >= 2
ORDER BY reviews DESC
LIMIT 150
