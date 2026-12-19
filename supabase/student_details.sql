-- Student details a school keeps: height, weight and date of birth. Applied as migration "student_details".
-- All optional. Only the student's own school's teachers can read them (the students table rules).
alter table students add column if not exists height_cm numeric check (height_cm is null or height_cm between 40 and 250);
alter table students add column if not exists weight_kg numeric check (weight_kg is null or weight_kg between 5 and 250);
alter table students add column if not exists dob date check (dob is null or dob >= date '1950-01-01');
