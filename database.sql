CREATE DATABASE MeridianDB;
GO
USE MeridianDB;
CREATE TABLE Users(Id INT IDENTITY PRIMARY KEY, Name NVARCHAR(80) NOT NULL, Email NVARCHAR(120) NOT NULL UNIQUE,
  PasswordHash NVARCHAR(200) NOT NULL, Role VARCHAR(10) NOT NULL DEFAULT 'customer', Joined DATE NOT NULL DEFAULT GETDATE());
CREATE TABLE Cars(Id INT IDENTITY PRIMARY KEY, Make NVARCHAR(40) NOT NULL, Model NVARCHAR(60) NOT NULL, Year INT, Price INT,
  Body VARCHAR(20), Fuel VARCHAR(20), Km INT, Cond VARCHAR(4), Hp INT, Trans VARCHAR(30));
CREATE TABLE Services(Id INT IDENTITY PRIMARY KEY, Name NVARCHAR(80), Duration VARCHAR(20), Price INT);
CREATE TABLE Bookings(Id INT IDENTITY PRIMARY KEY, UserId INT NOT NULL REFERENCES Users(Id), Type VARCHAR(12), Item NVARCHAR(150),
  CarId INT NULL REFERENCES Cars(Id) ON DELETE SET NULL, ServiceId INT NULL REFERENCES Services(Id),
  BookingDate DATE, BookingTime VARCHAR(5), Status VARCHAR(12) NOT NULL DEFAULT 'Pending', Ref VARCHAR(10) NULL);
CREATE UNIQUE INDEX UX_Ref ON Bookings(Ref) WHERE Ref IS NOT NULL;
CREATE TABLE Messages(Id INT IDENTITY PRIMARY KEY, Name NVARCHAR(80), Email NVARCHAR(120), Body NVARCHAR(1000), Sent DATETIME DEFAULT GETDATE());

INSERT Cars VALUES ('Aston','Vantage',2026,168000,'Coupe','Petrol',0,'new',656,'8-speed auto'),
('Porsche','Taycan 4S',2026,112000,'Sedan','Electric',0,'new',562,'2-speed auto'),
('BMW','X5 M60i',2026,104000,'SUV','Petrol',0,'new',523,'8-speed auto'),
('Mercedes','EQE 350',2025,78000,'Sedan','Electric',0,'new',288,'Single-speed'),
('Audi','RS6 Avant',2022,96000,'Wagon','Petrol',31000,'used',591,'8-speed auto'),
('Land Rover','Defender 110',2021,61000,'SUV','Diesel',48000,'used',296,'8-speed auto'),
('Tesla','Model 3',2022,29500,'Sedan','Electric',42000,'used',283,'Single-speed'),
('Jaguar','F-Type',2020,58000,'Coupe','Petrol',36000,'used',444,'8-speed auto');
INSERT Services VALUES ('Oil & filter change','1 hr',90),('Brake pads & discs','3 hrs',320),('Full inspection','2 hrs',140),
('Tyre rotation & alignment','1.5 hrs',110),('Battery check & EV diagnostics','2 hrs',150),('Major service','1 day',480);
