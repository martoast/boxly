// node --experimental-strip-types utils/labelTracking.test.mjs
// Barcode strings are the real decodes (ZXing + zbar) of the first 11 warehouse label photos, 2026-10-07.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { trackingFrom, trackingsFrom, assignTracking, readDistance, barcodeForPrinted } from './labelTracking.ts'

const GS = '\u001d'

test('carriers from real barcodes', () => {
  assert.deepEqual(trackingFrom('1Z02721A0322088531'), { tracking: '1Z02721A0322088531', carrier: 'ups' })
  assert.deepEqual(trackingFrom('BTS_054002QMMA7'), { tracking: 'BTS_054002QMMA7', carrier: 'better_trucks' })
  assert.deepEqual(trackingFrom('1LSCXLV000VI163'), { tracking: '1LSCXLV000VI163', carrier: 'lasership' })
  assert.deepEqual(trackingFrom(`42092173${GS}9400150106151227876306`), { tracking: '9400150106151227876306', carrier: 'usps' })
  assert.deepEqual(trackingFrom('420921739400150106151227876306'), { tracking: '9400150106151227876306', carrier: 'usps' }) // zbar drops the GS
  assert.deepEqual(trackingFrom('42092173<GS>9200190324189104477539'), { tracking: '9200190324189104477539', carrier: 'usps' }) // escaped GS
  assert.deepEqual(trackingFrom('4209217392395903097714581238496053'), { tracking: '92395903097714581238496053', carrier: 'usps' })
  assert.deepEqual(trackingFrom('TF105840000312323969'), { tracking: '0000312323969', carrier: 'tforce' })
  assert.deepEqual(trackingFrom('9622080100008275361000540469486236'), { tracking: '540469486236', carrier: 'fedex' })
})

test('routing codes, cartons and store junk are not tracking numbers', () => {
  for (const junk of ['42092173', '420921732717', '420921730000', '00006629191162909278', '00006372953228713060', 'SPB8wBbvp1_001_v', '090620376', '', null]) {
    assert.equal(trackingFrom(junk), null, String(junk))
  }
})

test('LaserShip 2D code carries the recipient name', () => {
  const t = trackingFrom('1LSCXLV000VP9GS|2|CXLV|RADLRLCA|GRND|SAN|92173|US|CA|92173-2717|SAN YSIDRO|157 VIRGINIA AVE|FGM Daniel Arellano|FGM Daniel Arellano|835 SAN YSIDRO|')
  assert.equal(t.tracking, '1LSCXLV000VP9GS')
  assert.equal(t.name, 'FGM Daniel Arellano')
})

test('one photo: duplicates merge, junk dropped', () => {
  const codes = trackingsFrom(['42092173', '1Z22FW26YN93529953', `42092173${GS}92395903097714581238496053`, '4209217392395903097714581238496053', '00006372953228713060'])
  assert.deepEqual(codes.map((c) => c.tracking), ['1Z22FW26YN93529953', '92395903097714581238496053'])
})

test('the model read picks the barcode, even when it garbled the digits', () => {
  const codes = trackingsFrom(['1LSCXLV000VI163'])
  // the model's real misread of this label
  const [r] = assignTracking(['1LSCXLV000U1163'], codes)
  assert.equal(r.pick.tracking, '1LSCXLV000VI163')
})

test('UPS SurePost: UPS number wins, USPS leg kept as other', () => {
  const codes = trackingsFrom(['1Z22FW26YN93529953', '4209217392395903097714581238496053'])
  const [r] = assignTracking(['1Z22FW2693529953'], codes) // model dropped two characters
  assert.equal(r.pick.tracking, '1Z22FW26YN93529953')
  assert.deepEqual(r.others.map((c) => c.tracking), ['92395903097714581238496053'])
  const [usps] = assignTracking(['9239 5903 0977 1458 1238 4960 53'], codes) // model read the USPS DELIVER TO block
  assert.equal(usps.pick.tracking, '1Z22FW26YN93529953')
  assert.deepEqual(usps.others.map((c) => c.tracking), ['92395903097714581238496053'])
  const [blind] = assignTracking([null], codes) // model saw no number: UPS first
  assert.equal(blind.pick.tracking, '1Z22FW26YN93529953')
})

test('two boxes in one photo: the hidden one never inherits the visible one\'s number', () => {
  const codes = trackingsFrom(['1Z07F8A70396079847', '42092173'])
  const r = assignTracking([null, '1Z07F8A70396079847'], codes) // hidden FedEx label listed first
  assert.equal(r[1].pick.tracking, '1Z07F8A70396079847')
  assert.equal(r[0].pick, null)
})

test('no barcodes: nothing picked', () => {
  assert.deepEqual(assignTracking(['1Z07F8A70396079847'], []), [{ pick: null, others: [] }])
})

test('readDistance', () => {
  assert.equal(readDistance('1Z 027 21A 03 2208 8531', '1Z02721A0322088531'), 0)
  assert.equal(readDistance(null, 'X'), 1)
})

test('carriers seen on real labels 2026-12-08 (barcode decoded, number lost)', () => {
  assert.deepEqual(trackingFrom('1001910564080009217300550632954586'), { tracking: '550632954586', carrier: 'fedex' }) // TRK# 5506 3295 4586
  assert.deepEqual(trackingFrom('89241ff57a136c2e1'), { tracking: '89241ff57a136c2e1', carrier: 'veho' })
  assert.deepEqual(trackingFrom('DDSTYBXO2OH4MC0ID'), { tracking: 'DDSTYBXO2OH4MC0ID', carrier: 'dashlink' })
  assert.deepEqual(trackingFrom('GFUS01079434352132'), { tracking: 'GFUS01079434352132', carrier: 'gofo' })
  assert.deepEqual(trackingFrom('JT22460744000795'), { tracking: 'JT22460744000795', carrier: 'jt' })
  assert.deepEqual(trackingFrom('LT147748213SG'), { tracking: 'LT147748213SG', carrier: 'intl_post' })
  assert.deepEqual(trackingFrom('SPXSAN138403709665'), { tracking: 'SPXSAN138403709665', carrier: 'speedx' }) // QR and Code 128 both
  assert.equal(trackingFrom('10000000000144953188'), null, 'a Veho routing number is not a tracking')
  assert.equal(trackingFrom('27601258511913'), null, 'a store carton number is not a tracking')
  assert.equal(trackingFrom('12345678901234567'), null, 'digits only are never Veho hex')
})

test('an unknown carrier: the barcode that is the printed number wins, typos forgiven', () => {
  const raws = ['MI125111201261912402', '125111201261912402']
  assert.deepEqual(barcodeForPrinted('M1125111201264912402', raws), { tracking: 'MI125111201261912402', carrier: '' })
  assert.equal(barcodeForPrinted('1Z999AA10123456784', raws), null, 'nothing like the read')
  assert.equal(barcodeForPrinted('(00) 0 00 88516 609581031 3', ['00000885166095810313', '42092173']), null, 'never an SSCC or ZIP')
  assert.equal(barcodeForPrinted(null, raws), null)
})

test('DHL Express: the 10-digit waybill beats the JJD piece number; 10 digits alone stay nothing', () => {
  assert.deepEqual(trackingsFrom(['6091477291', '2LUS92173+48000001', 'JJD014600012856761286']), [{ tracking: '6091477291', carrier: 'dhl', name: null }])
  assert.deepEqual(trackingsFrom(['JJD014600012856761286']).map((t) => t.tracking), ['JJD014600012856761286'], 'no waybill decoded: the piece number')
  assert.deepEqual(trackingsFrom(['9622085030000816983100544111218640', '1646900438']).map((t) => t.tracking), ['544111218640'], 'FedEx: a 10-digit code is ignored')
})

test('FedEx / OnTrac 2D code: tracking + the exact printed name', () => {
  const fedex = '[)>\u001e01\u001d0292173\u001d840\u001d804\u001d551349791442\u001dFDEG\u001d0208081351\u001d324\u001d\u001d1/1\u001d4.2LB\u001dN\u001d157 VIRGINIA AVE\u001dSan Ysidro\u001dCA\u001dBOXLY Hector Irigoyen\u001e06\u001d10ZGH007\u001d12Z2224479871\u001d31Z9632080400208081351700551349791442\u001d14ZSuite 835\u001d34Z01\u001d\u001e\u0004'
  assert.deepEqual(trackingFrom(fedex), { tracking: '551349791442', carrier: 'fedex', name: 'BOXLY Hector Irigoyen' })
  const ontrac = '[)>\u001e01\u001d0292173\u001d840\u001d01\u001dC12234351130214\u001dEMSY\u001d222655\u001d335\u001d\u001d1/1\u001d1.00LB\u001dN\u001d157 Virginia Ave #835\u001dSan Ysidro\u001dCA\u001d\u001e06\u001d3Z01\u001d11ZBoxly Fabiola Perez\u001d12Z3204102560\u001d14Z\u001d\u001e\u0004'
  assert.deepEqual(trackingFrom(ontrac), { tracking: 'C12234351130214', carrier: 'ontrac', name: 'Boxly Fabiola Perez' })
  // the linear FedEx barcode and its 2D code are one package: one tracking, the name kept
  assert.deepEqual(trackingsFrom(['9632080400208081351700551349791442', fedex]), [{ tracking: '551349791442', carrier: 'fedex', name: 'BOXLY Hector Irigoyen' }])
  assert.deepEqual(trackingFrom('MI125111201261912402'), { tracking: 'MI125111201261912402', carrier: 'ups_mi' })
})

test('FedEx Express 2D: the 16-digit field is the 12-digit TRK# + a form code', () => {
  const express = '[)>\u001e01\u001d0292173\u001d840\u001d01\u001d8780557264170201\u001dFDE\u001d276264630\u001d274\u001d\u001d1/1\u001d23.00LB\u001dN\u001d157 Virginia Ave Ste 835\u001dSAN YSIDRO\u001dCA\u001dSaul Barragan\u001e06\u001d10ZED008\u001d\u001e\u0004'
  assert.deepEqual(trackingFrom(express), { tracking: '878055726417', carrier: 'fedex', name: 'Saul Barragan' })
})
