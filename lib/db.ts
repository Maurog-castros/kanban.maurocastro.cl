import mysql from "mysql2/promise";

const required = ["IPDB", "DBUSER", "DBPASS", "DBNAME"] as const;

for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Missing required database setting: ${key}`);
  }
}

export const db = mysql.createPool({
  host: process.env.IPDB,
  user: process.env.DBUSER,
  password: process.env.DBPASS,
  database: process.env.DBNAME,
  connectionLimit: 5,
  enableKeepAlive: true,
  charset: "utf8mb4",
});
