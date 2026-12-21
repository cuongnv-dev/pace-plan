// The runner's local day is Asia/Ho_Chi_Minh (+07); set before workers start so they inherit it. QA_TZ runs a suite in another zone.
export default function setup() {
  process.env.TZ = process.env.QA_TZ ?? 'Asia/Ho_Chi_Minh';
}
