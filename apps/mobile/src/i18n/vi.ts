// All UI strings (Vietnamese, the only locale). `as const` keeps literal types so i18next type-checks keys and {{params}}.
const vi = {
  pace: {
    title: 'Pace',
    resultRange: 'Nhập kết quả từ {{minKm}} km đến {{maxKm}} km',
    calculate: 'Tính',
    createPlan: 'Tạo giáo án',
    vdotLabel: 'VDOT ước tính',
    zonesTitle: 'Pace theo vùng',
    resultAnnounce: 'VDOT ước tính {{vdot}}. Bảng pace ở bên dưới.',
    estimateNote: 'VDOT và pace là ước tính, dựa trên phương pháp của Jack Daniels.',
  },
  signIn: {
    title: 'Đăng nhập',
    description: 'Đăng nhập để tạo giáo án và lưu lại các buổi chạy của bạn.',
    method: 'Dựa trên phương pháp Jack Daniels',
    google: 'Tiếp tục với Google',
    later: 'Để sau',
  },
  form: {
    distance: 'Cự ly',
    custom: 'Khác',
    customKm: 'Quãng đường (km)',
    customKmHint: 'Ví dụ 21,1',
    duration: 'Thời gian',
    durationHint: 'Chỉ cần gõ số, ví dụ 14500 thành 1:45:00',
    date: 'Ngày chạy',
  },
  errors: {
    signInFailed: 'Không đăng nhập được. Thử lại nhé.',
    signInNetwork: 'Không có kết nối mạng. Kiểm tra mạng rồi thử lại.',
    distanceInvalid: 'Nhập số km, ví dụ 21,1',
    distanceOutOfRange: 'Quãng đường phải từ {{minKm}} km đến {{maxKm}} km',
    durationInvalid: 'Nhập đủ phút và giây, ví dụ 2530 thành 25:30',
    durationOutOfRange: 'Thời gian phải từ {{min}} đến {{max}}. Từ 1 giờ trở lên, gõ cả giờ, ví dụ 14500 thành 1:45:00',
    vdotOutOfRange: 'App chưa hỗ trợ thành tích này, chúng tôi đang hoàn thiện.',
    dateInFuture: 'Ngày chạy không được sau hôm nay',
  },
  warnings: {
    resultAging: 'Kết quả đã hơn 6 tuần, pace có thể không còn đúng.',
    resultStale: 'Kết quả đã hơn 12 tuần, pace có thể không còn đúng.',
  },
  zones: {
    spoken: '{{zone}}, {{name}}, {{pace}} mỗi km, {{speed}} km/h. {{purpose}}',
    spokenPace: '{{min}} phút {{sec}} giây',
    spokenRange: '{{from}} đến {{to}}',
    detail: '{{speed}} km/h · {{purpose}}',
    E: { name: 'Easy', purpose: 'Chạy nhẹ, xây nền aerobic và hồi phục.' },
    M: { name: 'Marathon', purpose: 'Pace thi đấu marathon.' },
    T: { name: 'Threshold', purpose: 'Ngưỡng lactate, "khó mà thoải mái".' },
    I: { name: 'Interval', purpose: 'Chạm VO2max, mỗi lần 3–5 phút.' },
    R: { name: 'Repetition', purpose: 'Tốc độ và kỹ thuật, lần ngắn, nghỉ đủ.' },
  },
} as const;

export default vi;
