const http = require('http');

const options = {
  hostname: 'localhost',
  port: 3000,
  path: '/api/user/history',
  method: 'GET',
  headers: {
    'x-demo-user': '1'
  }
};

const req = http.request(options, (res) => {
  let data = '';
  res.on('data', (chunk) => {
    data += chunk;
  });
  res.on('end', () => {
    console.log(JSON.stringify(JSON.parse(data), null, 2));
  });
});

req.on('error', (error) => {
  console.error(error);
});

req.end();
