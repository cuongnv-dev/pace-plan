// The runner's local day is Asia/Ho_Chi_Minh (+07); set before workers start so they inherit it.
export default function setup() {
  process.env.TZ = 'Asia/Ho_Chi_Minh';
}
