CREATE DATABASE  IF NOT EXISTS `agriknow` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;
USE `agriknow`;
-- MySQL dump 10.13  Distrib 8.0.43, for Win64 (x86_64)
--
-- Host: 127.0.0.1    Database: agriknow
-- ------------------------------------------------------
-- Server version	8.0.43

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `admins`
--

DROP TABLE IF EXISTS `admins`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `admins` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `username` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `password_hash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'bcrypt hash (cost 12)',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_admins_username` (`username`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `admins`
--

LOCK TABLES `admins` WRITE;
/*!40000 ALTER TABLE `admins` DISABLE KEYS */;
INSERT INTO `admins` VALUES (1,'admin','$2a$12$K4n/qLhXt0X9.jycW9KiHu3Y7UfBGsp4Sku4b0ZmhJ1pjHgItM8wi','2026-11-28 16:04:47');
/*!40000 ALTER TABLE `admins` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `comments`
--

DROP TABLE IF EXISTS `comments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `comments` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `post_id` int unsigned NOT NULL,
  `user_id` int unsigned NOT NULL,
  `body` varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_comments_post` (`post_id`,`created_at`),
  KEY `idx_comments_user` (`user_id`),
  CONSTRAINT `fk_comments_post` FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_comments_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `comments`
--

LOCK TABLES `comments` WRITE;
/*!40000 ALTER TABLE `comments` DISABLE KEYS */;
/*!40000 ALTER TABLE `comments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `info_articles`
--

DROP TABLE IF EXISTS `info_articles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `info_articles` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `icon` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'book' COMMENT 'id of a symbol in public/icons.svg',
  `title` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `summary` varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL,
  `admin_id` int unsigned DEFAULT NULL COMMENT 'NULL = built-in article, otherwise added by that admin',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `fk_info_admin` (`admin_id`),
  CONSTRAINT `fk_info_admin` FOREIGN KEY (`admin_id`) REFERENCES `admins` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `info_articles`
--

LOCK TABLES `info_articles` WRITE;
/*!40000 ALTER TABLE `info_articles` DISABLE KEYS */;
INSERT INTO `info_articles` VALUES (1,'sprout','Rice Planting','Learn how to prepare the land, choose seeds, and properly plant rice.',NULL,'2026-11-28 16:04:47'),(2,'flask','Fertilization','Understand the importance of nutrients and proper fertilizer application.',NULL,'2026-11-28 16:04:47'),(3,'bug','Pest Control','Identify common pests and learn basic ways to protect rice plants.',NULL,'2026-11-28 16:04:47'),(4,'droplets','Water Management','Learn simple techniques for managing water in rice fields.',NULL,'2026-11-28 16:04:47'),(5,'wheat','Harvesting','Learn when and how to harvest rice properly to maintain good quality.',NULL,'2026-11-28 16:04:47'),(6,'package','Rice Storage','Learn basic practices for storing harvested rice safely.',NULL,'2026-11-28 16:04:47');
/*!40000 ALTER TABLE `info_articles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `info_points`
--

DROP TABLE IF EXISTS `info_points`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `info_points` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `article_id` int unsigned NOT NULL,
  `position` tinyint unsigned NOT NULL DEFAULT '0',
  `text` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_points_article` (`article_id`,`position`),
  CONSTRAINT `fk_points_article` FOREIGN KEY (`article_id`) REFERENCES `info_articles` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=19 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `info_points`
--

LOCK TABLES `info_points` WRITE;
/*!40000 ALTER TABLE `info_points` DISABLE KEYS */;
INSERT INTO `info_points` VALUES (1,1,0,'Level and plow the field, then harrow it so the soil is soft mud.'),(2,1,1,'Choose certified, healthy seed suited to your season and soak it before sowing.'),(3,1,2,'Transplant seedlings at about 14–21 days old, 1–2 seedlings per hill.'),(4,2,0,'Test your soil or ask your local agriculture office for a recommendation.'),(5,2,1,'Apply a basal dose before or at transplanting, then top-dress at tillering and panicle initiation.'),(6,2,2,'Avoid too much nitrogen: it makes plants lodge and attracts pests.'),(7,3,0,'Walk the field every few days and check the base of the plants.'),(8,3,1,'Common pests include stem borers, brown planthoppers and rice bugs.'),(9,3,2,'Keep weeds down, drain the field when advised, and use pesticides only when needed.'),(10,4,0,'Keep shallow water (2–5 cm) after transplanting to help seedlings establish.'),(11,4,1,'Alternate wetting and drying can save water without hurting yield.'),(12,4,2,'Drain the field about 7–10 days before harvest.'),(13,5,0,'Harvest when about 80–85% of the grains turn golden-yellow.'),(14,5,1,'Cut, thresh and dry promptly to limit grain loss and quality drop.'),(15,5,2,'Dry grain to around 14% moisture before storage.'),(16,6,0,'Store only well-dried grain in clean, airtight containers or sacks.'),(17,6,1,'Keep sacks on pallets, away from walls and the floor.'),(18,6,2,'Check regularly for weevils, moisture and rats.');
/*!40000 ALTER TABLE `info_points` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `post_helpful`
--

DROP TABLE IF EXISTS `post_helpful`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `post_helpful` (
  `post_id` int unsigned NOT NULL,
  `user_id` int unsigned NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`post_id`,`user_id`),
  KEY `fk_helpful_user` (`user_id`),
  CONSTRAINT `fk_helpful_post` FOREIGN KEY (`post_id`) REFERENCES `posts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_helpful_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `post_helpful`
--

LOCK TABLES `post_helpful` WRITE;
/*!40000 ALTER TABLE `post_helpful` DISABLE KEYS */;
INSERT INTO `post_helpful` VALUES (2,1,'2026-11-28 16:04:48'),(4,2,'2026-11-28 16:04:48'),(4,3,'2026-11-28 16:04:48');
/*!40000 ALTER TABLE `post_helpful` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `posts`
--

DROP TABLE IF EXISTS `posts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `posts` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int unsigned NOT NULL,
  `type` enum('question','tip','experience') COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `body` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_posts_created` (`created_at`),
  KEY `idx_posts_user` (`user_id`),
  KEY `idx_posts_type` (`type`),
  CONSTRAINT `fk_posts_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `posts`
--

LOCK TABLES `posts` WRITE;
/*!40000 ALTER TABLE `posts` DISABLE KEYS */;
INSERT INTO `posts` VALUES (1,4,'question','What fertilizer is good for rice?','I am currently growing rice and I want to know what fertilizer is recommended during the early stage.','2026-11-28 14:04:48'),(2,2,'tip','Farming Tip','Always check your rice field regularly so you can identify pests and plant problems early.','2026-11-28 11:04:48'),(3,3,'experience','Sharing my planting experience','Preparing the field properly before planting helped me maintain healthier rice plants.','2026-11-27 16:04:48'),(4,1,'experience','My experience in rice planting','I want to share some simple practices that helped me during the planting season.','2026-11-22 16:04:48'),(5,1,'question','Question about pest control','What are some common ways to prevent pests in rice fields?','2026-11-23 16:04:48');
/*!40000 ALTER TABLE `posts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `report_exports`
--

DROP TABLE IF EXISTS `report_exports`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `report_exports` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `admin_id` int unsigned DEFAULT NULL,
  `format` enum('xlsx','pdf') COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `fk_export_admin` (`admin_id`),
  CONSTRAINT `fk_export_admin` FOREIGN KEY (`admin_id`) REFERENCES `admins` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `report_exports`
--

LOCK TABLES `report_exports` WRITE;
/*!40000 ALTER TABLE `report_exports` DISABLE KEYS */;
INSERT INTO `report_exports` VALUES (1,1,'pdf','2026-11-28 16:13:23');
/*!40000 ALTER TABLE `report_exports` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sessions`
--

DROP TABLE IF EXISTS `sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sessions` (
  `token_hash` char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `user_id` int unsigned DEFAULT NULL,
  `admin_id` int unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `expires_at` datetime NOT NULL,
  PRIMARY KEY (`token_hash`),
  KEY `idx_sessions_expires` (`expires_at`),
  KEY `fk_sessions_user` (`user_id`),
  KEY `fk_sessions_admin` (`admin_id`),
  CONSTRAINT `fk_sessions_admin` FOREIGN KEY (`admin_id`) REFERENCES `admins` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sessions_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sessions`
--

LOCK TABLES `sessions` WRITE;
/*!40000 ALTER TABLE `sessions` DISABLE KEYS */;
INSERT INTO `sessions` VALUES ('01b993789915eaeb03e36cd2475fd0ef5b2f548a46d176906b6465f748bae0e5',NULL,1,'2026-11-28 16:13:08','2026-11-29 00:13:09'),('56522ca6cc597223ab155574a41e069bebae955db0035c2525224d34a45fcc65',NULL,1,'2026-11-28 16:37:57','2026-11-29 00:37:58'),('9eac008f75d19e23f4c224068121af3bcfa18b4d7f3104b2ee69bdcd1a782882',NULL,1,'2026-11-28 16:26:24','2026-11-29 00:26:25');
/*!40000 ALTER TABLE `sessions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `password_hash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'bcrypt hash (cost 12), never plain text',
  `location` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `bio` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  `status` enum('active','suspended') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
  `joined_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `last_login_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  KEY `idx_users_joined` (`joined_at`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (1,'John Carlo','john@example.com','$2a$12$2NRQAwV81slsLwyzd3YCMeEvU7AwWP.yuVf4a7hw7rdWwXRql/6Ey','Vigan City, Ilocos Sur','Rice farmer with experience in planting and harvesting. I like sharing farming knowledge with other farmers.','active','2026-11-26 16:04:48','2026-11-28 16:25:45'),(2,'Amihan Yumi','amihan@example.com','$2a$12$2NRQAwV81slsLwyzd3YCMeEvU7AwWP.yuVf4a7hw7rdWwXRql/6Ey','Vigan City, Ilocos Sur','','active','2026-11-25 16:04:48','2026-11-28 16:40:24'),(3,'Kurt Vasquez','kurt@example.com','$2a$12$2NRQAwV81slsLwyzd3YCMeEvU7AwWP.yuVf4a7hw7rdWwXRql/6Ey','Vigan City, Ilocos Sur','','active','2026-11-24 16:04:48',NULL),(4,'Lorie Mar Sevi','lorie@example.com','$2a$12$2NRQAwV81slsLwyzd3YCMeEvU7AwWP.yuVf4a7hw7rdWwXRql/6Ey','Vigan City, Ilocos Sur','','active','2026-11-23 16:04:48',NULL);
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Temporary view structure for view `v_farmer_stats`
--

DROP TABLE IF EXISTS `v_farmer_stats`;
/*!50001 DROP VIEW IF EXISTS `v_farmer_stats`*/;
SET @saved_cs_client     = @@character_set_client;
/*!50503 SET character_set_client = utf8mb4 */;
/*!50001 CREATE VIEW `v_farmer_stats` AS SELECT 
 1 AS `id`,
 1 AS `name`,
 1 AS `email`,
 1 AS `location`,
 1 AS `status`,
 1 AS `joined_at`,
 1 AS `post_count`,
 1 AS `comment_count`,
 1 AS `helpful_received`*/;
SET character_set_client = @saved_cs_client;

--
-- Temporary view structure for view `v_post_stats`
--

DROP TABLE IF EXISTS `v_post_stats`;
/*!50001 DROP VIEW IF EXISTS `v_post_stats`*/;
SET @saved_cs_client     = @@character_set_client;
/*!50503 SET character_set_client = utf8mb4 */;
/*!50001 CREATE VIEW `v_post_stats` AS SELECT 
 1 AS `id`,
 1 AS `type`,
 1 AS `title`,
 1 AS `created_at`,
 1 AS `user_id`,
 1 AS `author`,
 1 AS `helpful_count`,
 1 AS `comment_count`*/;
SET character_set_client = @saved_cs_client;

--
-- Temporary view structure for view `v_unanswered_questions`
--

DROP TABLE IF EXISTS `v_unanswered_questions`;
/*!50001 DROP VIEW IF EXISTS `v_unanswered_questions`*/;
SET @saved_cs_client     = @@character_set_client;
/*!50503 SET character_set_client = utf8mb4 */;
/*!50001 CREATE VIEW `v_unanswered_questions` AS SELECT 
 1 AS `id`,
 1 AS `type`,
 1 AS `title`,
 1 AS `created_at`,
 1 AS `user_id`,
 1 AS `author`,
 1 AS `helpful_count`,
 1 AS `comment_count`*/;
SET character_set_client = @saved_cs_client;

--
-- Final view structure for view `v_farmer_stats`
--

/*!50001 DROP VIEW IF EXISTS `v_farmer_stats`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_0900_ai_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 DEFINER=`root`@`localhost` SQL SECURITY DEFINER */
/*!50001 VIEW `v_farmer_stats` AS select `u`.`id` AS `id`,`u`.`name` AS `name`,`u`.`email` AS `email`,`u`.`location` AS `location`,`u`.`status` AS `status`,`u`.`joined_at` AS `joined_at`,(select count(0) from `posts` `p` where (`p`.`user_id` = `u`.`id`)) AS `post_count`,(select count(0) from `comments` `c` where (`c`.`user_id` = `u`.`id`)) AS `comment_count`,(select count(0) from (`post_helpful` `h` join `posts` `p` on((`p`.`id` = `h`.`post_id`))) where (`p`.`user_id` = `u`.`id`)) AS `helpful_received` from `users` `u` */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;

--
-- Final view structure for view `v_post_stats`
--

/*!50001 DROP VIEW IF EXISTS `v_post_stats`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_0900_ai_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 DEFINER=`root`@`localhost` SQL SECURITY DEFINER */
/*!50001 VIEW `v_post_stats` AS select `p`.`id` AS `id`,`p`.`type` AS `type`,`p`.`title` AS `title`,`p`.`created_at` AS `created_at`,`u`.`id` AS `user_id`,`u`.`name` AS `author`,(select count(0) from `post_helpful` `h` where (`h`.`post_id` = `p`.`id`)) AS `helpful_count`,(select count(0) from `comments` `c` where (`c`.`post_id` = `p`.`id`)) AS `comment_count` from (`posts` `p` join `users` `u` on((`u`.`id` = `p`.`user_id`))) */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;

--
-- Final view structure for view `v_unanswered_questions`
--

/*!50001 DROP VIEW IF EXISTS `v_unanswered_questions`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_0900_ai_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 DEFINER=`root`@`localhost` SQL SECURITY DEFINER */
/*!50001 VIEW `v_unanswered_questions` AS select `v_post_stats`.`id` AS `id`,`v_post_stats`.`type` AS `type`,`v_post_stats`.`title` AS `title`,`v_post_stats`.`created_at` AS `created_at`,`v_post_stats`.`user_id` AS `user_id`,`v_post_stats`.`author` AS `author`,`v_post_stats`.`helpful_count` AS `helpful_count`,`v_post_stats`.`comment_count` AS `comment_count` from `v_post_stats` where ((`v_post_stats`.`type` = 'question') and (`v_post_stats`.`comment_count` = 0)) */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-11-29  0:57:09
