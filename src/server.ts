import app from "./app";
import config from "./config";
import initDB from "./db";

const main = () => {
  app.listen(config.port, () => {
    console.log(`Server is running on port ${config.port}`);
  });
  initDB();
};

main();
