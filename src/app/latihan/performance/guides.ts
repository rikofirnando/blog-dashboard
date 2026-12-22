import type { Translate } from "./visuals";

const k6 = `import http from 'k6/http';
import { group, check, sleep, fail } from 'k6';
export const options = {
  stages: [{ duration: '10s', target: 1 },
    { duration: '30s', target: 1 }, { duration: '10s', target: 0 }],
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate==1']
  }
};
const api = (__ENV.BASE_URL || 'http://localhost:3000') + '/api/practice';
let token;
function request(method, path, body, statuses = [200]) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = http.request(method, api + path, body ? JSON.stringify(body) : null, { headers });
  if (!check(res, { 'expected status': r => statuses.includes(r.status) })) fail(path);
  return res.json('data');
}
export default function () {
  try {
    group('Shop', () => {
      if (!token) {
        token = request('POST', '/auth/login', {
          email: __ENV.LAB_EMAIL, password: __ENV.LAB_PASSWORD
        }).access_token;
        if (!token) fail('Missing token');
      }
      const product = request('GET', '/products?limit=10').find(p => p.stock > 0);
      if (!product) fail('No stock');
      const productId = product.id;
      sleep(1);
      request('GET', '/products/' + productId);
      sleep(1);
      const line = request('POST', '/cart/items', { productId, quantity: 1 }, [200, 201]);
      try {
        const cart = request('GET', '/cart');
        check(cart, { 'item in cart': c => c.items.some(i => i.id === line.id && i.product.id === productId) });
      } finally {
        request('DELETE', '/cart/items/' + line.id);
      }
    });
  } finally { sleep(2); }
}`;

const locust = `import os
from locust import HttpUser, task, between
from locust.exception import StopUser

class Shop(HttpUser):
    host = os.getenv("BASE_URL", "http://localhost:3000")
    wait_time = between(1, 3)

    def call(self, method, path, body=None, statuses=(200,), valid=lambda d: True):
        with self.client.request(method, "/api/practice" + path, json=body,
                                 name="/api/practice/cart/items/:id" if method == "DELETE" else None,
                                 catch_response=True) as res:
            if res.status_code in statuses:
                try:
                    data = res.json()["data"]
                    if valid(data):
                        return data
                except (ValueError, KeyError, TypeError):
                    pass
            res.failure("Unexpected Shop response")
        raise StopUser()

    def on_start(self):
        login = self.call("POST", "/auth/login", {
            "email": os.environ["LAB_EMAIL"], "password": os.environ["LAB_PASSWORD"]
        }, valid=lambda d: bool(d["access_token"]))
        self.client.headers.update({"Authorization": "Bearer " + login["access_token"]})

    @task
    def shop(self):
        products = self.call("GET", "/products?limit=10",
                             valid=lambda rows: any(p["stock"] > 0 for p in rows))
        productId = next(p["id"] for p in products if p["stock"] > 0)
        self.wait()
        self.call("GET", f"/products/{productId}")
        self.wait()
        line = self.call("POST", "/cart/items", {"productId": productId, "quantity": 1}, (200, 201))
        try:
            self.call("GET", "/cart", valid=lambda d: any(
                i["id"] == line["id"] and i["product"]["id"] == productId for i in d["items"]))
        finally:
            self.call("DELETE", "/cart/items/" + str(line["id"]))`;

export function guides(t: Translate) {
  return [
    {
      id: "k6",
      name: "k6",
      code: k6,
      steps: [
        t(
          "Simpan sebagai shop-flow.js. Tiga stages menaikkan, menahan dan menurunkan beban. Untuk smoke gunakan 1 VU. Naikkan dua target pertama hanya sesuai izin.",
          "Save as shop-flow.js. Three stages ramp up, hold and taper off. Smoke with one VU. Raise the first two targets only as authorized.",
        ),
        t(
          "Login sekali per VU. group menyatukan request, check memastikan item muncul dan finally membersihkan baris. Ambang contoh 1%, sesuaikan ke 0,005 untuk SLA 0,5%.",
          "Log in once per VU. group collects requests, check verifies the item and finally cleans up. Adjust the sample 1% threshold to 0.005 for a 0.5% SLA.",
        ),
      ],
      run: "k6 run -e BASE_URL=http://localhost:3000 shop-flow.js\nk6 run --summary-export=summary.json shop-flow.js",
    },
    {
      id: "locust",
      name: "Locust",
      code: locust,
      steps: [
        t(
          "Simpan sebagai locustfile.py. on_start memasang Bearer per user. @task membaca stok, cek keranjang dan hapus item.",
          "Save as locustfile.py. on_start sets per-user Bearer. @task reads stock, checks the cart and removes the item.",
        ),
        t(
          "catch_response menandai respons tak sesuai lalu menghentikan user itu. Mulai 1 user di Web UI. Contoh headless untuk 20 user setelah smoke. --host mengalahkan BASE_URL.",
          "catch_response flags unexpected results and stops that user. Start with one UI user. Headless example for 20 after smoke. --host overrides BASE_URL.",
        ),
      ],
      run: "python -m pip install locust\nlocust -f locustfile.py --host http://localhost:3000\n→ http://localhost:8089\n\nlocust -f locustfile.py --headless -u 20 -r 2 -t 2m --host http://localhost:3000 --csv=hasil",
    },
    {
      id: "jmeter",
      name: "JMeter",
      code: `def base = System.getenv('BASE_URL') ?: 'http://localhost:3000'
vars.put('api', base + '/api/practice')
vars.put('email', System.getenv('LAB_EMAIL'))
vars.put('password', System.getenv('LAB_PASSWORD'))`,
      steps: [
        t(
          "Thread Group (1 thread, 1 loop) → HTTP Request Defaults → Header Manager (Content-Type application/json) → Constant Timer 1000 ms. Tempel Groovy di JSR223 PreProcessor login.",
          "Thread Group (1 thread, 1 loop) → HTTP Request Defaults → Header Manager (Content-Type application/json) → Constant Timer 1000 ms. Paste Groovy into login JSR223 PreProcessor.",
        ),
        t(
          "Buat HTTP Request sesuai urutan di atas. Gunakan URL penuh ${api}/auth/login dst., ganti {{nama}} dengan ${nama}. Login di Once Only Controller. Pasang Header Manager Authorization Bearer ${token} pada Simple Controller setelah login.",
          "Create HTTP Requests in the order above. Use full URLs ${api}/auth/login etc., replace {{name}} with ${name}. Login in Once Only Controller. Scope Authorization Bearer ${token} to a subsequent Simple Controller.",
        ),
        t(
          "JSON Extractor di login, katalog dan tambah item, masing-masing token = $.data.access_token, productId = $.data[?(@.stock > 0)].id (Match No. 1), cartItemId = $.data.id. Response Assertion kode 200, khusus tambah gunakan Matches 20[01]. Matikan View Results Tree.",
          "Attach JSON Extractors to login, list and add respectively. token = $.data.access_token, productId = $.data[?(@.stock > 0)].id (Match No. 1), cartItemId = $.data.id. Assert 200, add matches 20[01]. Disable View Results Tree.",
        ),
      ],
      run:
        t(
          "Simpan shop-flow.jmx. Pakai folder output kosong.",
          "Save shop-flow.jmx. Use an empty output directory.",
        ) + "\njmeter -n -t shop-flow.jmx -l results.jtl -e -o report-html",
    },
    {
      id: "postman",
      name: "Postman",
      code: `const data = pm.response.json().data;
pm.test("Shop", () => {
  pm.expect(pm.response.code).to.be.oneOf([200, 201]);
  if (data.access_token) pm.environment.set("token", data.access_token);
  if (Array.isArray(data)) pm.environment.set("productId", data.find(p => p.stock > 0).id);
  if (data.product) pm.environment.set("cartItemId", data.id);
  if (data.items) pm.expect(data.items.some(i => i.id === Number(pm.environment.get("cartItemId")))).to.be.true;
});`,
      steps: [
        t(
          "Buat Collection sesuai urutan di atas. Isi BASE_URL dengan http://localhost:3000, email dan password di environment lokal. Matikan cookie jar. Pilih No Auth untuk login, Bearer {{token}} untuk sisanya.",
          "Create the ordered Collection above. Set BASE_URL to http://localhost:3000, email and password in a local environment. Disable cookie jar. No Auth for login, Bearer {{token}} for the rest.",
        ),
        t(
          "Tempel di Post-response Collection. Skrip menyimpan token dan kedua ID. Login tiap putaran ikut terukur, awasi 429 dan jangan bandingkan langsung dengan login sekali per VU.",
          "Paste into Collection Post-response. It stores the token and both IDs. Login runs every iteration. Watch for 429 and distinguish this from once-per-VU login.",
        ),
      ],
      run:
        "Run → Performance → Fixed / Ramp up / Spike / Peak → VUs (1) → Duration (1 min) → Run\n" +
        t(
          "App atau Postman CLI untuk lokal. Cloud perlu target staging yang bisa dijangkau.",
          "Use the app or Postman CLI locally. Cloud needs reachable staging.",
        ),
    },
    {
      id: "insomnia",
      name: "Insomnia",
      code: `insomnia.test("Shop", () => {
  insomnia.expect(insomnia.response.code).to.be.oneOf([200, 201]);
  const data = insomnia.response.json().data;
  if (data.access_token) insomnia.environment.set("token", data.access_token);
  if (Array.isArray(data)) insomnia.environment.set("productId", data.find(p => p.stock > 0).id);
  if (data.product) insomnia.environment.set("cartItemId", data.id);
});`,
      steps: [
        t(
          "Di /latihan/api pilih Unduh OpenAPI JSON → Import File. Buat environment Local dengan BASE_URL http://localhost:3000, email dan password. Matikan cookie jar dan gunakan Bearer setelah login.",
          "Download OpenAPI JSON from /latihan/api → Import File. Create Local with BASE_URL http://localhost:3000, email and password. Disable cookie storage and use Bearer after login.",
        ),
        t(
          "Pasang After-response untuk cek status dan simpan variabel. Jalankan satu flow. Ekspor spesifikasi tanpa rahasia, lalu pindahkan assertion dan korelasi ke k6, Locust atau JMeter.",
          "Attach After-response for status and variables. Run one flow. Export the spec without secrets, then port assertions and correlation to k6, Locust or JMeter.",
        ),
      ],
      run:
        t(
          "Untuk Inso CLI buat juga unit test suite Shop pada dokumen Shop. Perintah ini menjalankan suite tersebut.",
          "For Inso CLI also create a Shop unit test suite in the Shop document. This command runs that suite.",
        ) + '\ninso run test "Shop" --env "Local"',
    },
    {
      id: "curl",
      name: "curl",
      code: `BASE_URL=\${BASE_URL:-http://localhost:3000}
for limit in 10 100; do
  curl -sS -o /dev/null -w "limit=$limit HTTP %{http_code} %{time_total}s %{size_download}B\\n" \\
    "$BASE_URL/api/practice/products?limit=$limit"
done`,
      steps: [
        t(
          "Dua GET publik membandingkan status, detik dan byte. Dua sampel belum cukup untuk p95.",
          "Two public GETs compare status, seconds and bytes. Two samples cannot establish p95.",
        ),
      ],
      run: t(
        "Tempel di terminal Bash atau simpan lalu jalankan bash shop.sh.",
        "Paste into Bash or save and run bash shop.sh.",
      ),
    },
  ];
}
