import { Pool } from "pg";
import config from "../config";
import { createTable } from "./schema";

export const pool = new Pool({
  connectionString: config.connection_string,
});

const initDB = async () => {
  try {
    await createTable();
    console.log("Database connection established successfully");
  } catch (error) {
    console.log(error);
  }
};

export default initDB;
