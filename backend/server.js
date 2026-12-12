// npm start -> serves the website (../frontend) and the API (/api/...) together.
const config = require("./config");
const app = require("./app");

app.listen(config.port, () => {
  console.log(`Juakazi site and API running:  http://localhost:${config.port}`);
  console.log(`Admin dashboard:               http://localhost:${config.port}/admin.html`);
});
