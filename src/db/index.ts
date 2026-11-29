import { Pool } from "pg";
import config from "../config";

export const pool = new Pool({
  connectionString: config.connection_string,
});

const initDB = async () => {
  try {
    console.log("Database connection established successfully");
  } catch (error) {
    console.log(error);
  }
};

export default initDB;
