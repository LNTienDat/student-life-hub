import { test as base, expect } from '@playwright/test';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
const require = createRequire(new URL('../../back/package.json', import.meta.url));
const { createPrismaClient } = require('./src/prismaClient');
const bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken');
const dbURL = new URL(process.env.DATABASE_URL || 'postgresql://invalid/');
if (!['localhost','127.0.0.1'].includes(dbURL.hostname) || !dbURL.pathname.endsWith('_test')) throw Error('Test DB required');
export const test = base.extend({
  // Keep test accounts alive until their browser contexts have closed. Deleting
  // them during a page refresh can race the server's final authenticated reads.
  testAccounts: [async ({ browserName }, provide) => {
    const prisma = createPrismaClient();
    const emails = new Set();
    try {
      await provide({ prisma, browserName, trackEmail: email => emails.add(email) });
    } finally {
      try {
        if (emails.size) await prisma.nguoiDung.deleteMany({ where: { email: { in: [...emails] } } });
      } finally {
        await prisma.$disconnect();
      }
    }
  }, { scope: 'worker' }],
  account: async ({ request, testAccounts }, provide) => {
    const { prisma, browserName, trackEmail } = testAccounts;
    const email = `e2e-${browserName}-${randomUUID()}@example.invalid`;
    const password = 'LifeHub-test-only-2026';
    const user = await prisma.nguoiDung.create({ data: { ten: 'E2E Student', email, matKhau: await bcrypt.hash(password,10) } });
    trackEmail(email);
    const token = jwt.sign({id:user.id,matKhauDoiLuc:user.matKhauDoiLuc.getTime()},'lifehub-e2e-isolated-only-20261029',{expiresIn:'1h'});
    const api = async (method, path, data) => {
      const response = await request.fetch('http://127.0.0.1:5063/api'+path, { method, data, headers:{Authorization:'Bearer '+token} });
      expect(response.ok(), method+' '+path+' '+await response.text()).toBeTruthy();
      return response.json();
    };
    await provide({ user, token, password, api, trackEmail });
  },
  session: async ({ page, account }, provide) => {
    await page.addInitScript(({user,token})=>{
      localStorage.setItem('user',JSON.stringify(user));localStorage.setItem('token',token);
    },{user:account.user,token:account.token});
    await provide(page);
  },
});
export { expect };
