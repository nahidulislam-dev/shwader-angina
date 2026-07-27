const SSLCommerzPayment = require("sslcommerz-lts");

const store_id = process.env.SSLCZ_STORE_ID;
const store_passwd = process.env.SSLCZ_STORE_PASSWD;
const is_live = process.env.SSLCZ_IS_LIVE === "true"; // false = sandbox

function getSslInstance() {
  return new SSLCommerzPayment(store_id, store_passwd, is_live);
}

module.exports = { getSslInstance, is_live };
