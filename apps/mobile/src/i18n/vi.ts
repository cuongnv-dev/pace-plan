// All UI strings (Vietnamese, the only locale). `as const` keeps literal types so i18next type-checks keys and {{params}}.
const vi = {
  tabs: {
    pace: 'Pace',
  },
  pace: {
    title: 'Pace',
    resultRange: 'Nhập kết quả từ {{minKm}} km đến {{maxKm}} km',
  },
} as const;

export default vi;
