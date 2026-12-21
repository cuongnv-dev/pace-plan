import ExpoModulesCore
import HealthKit
import UIKit

public class HealthRunsModule: Module {
  private let store = HKHealthStore()
  private let distanceType = HKQuantityType(.distanceWalkingRunning)
  private let heartRateType = HKQuantityType(.heartRate)

  public func definition() -> ModuleDefinition {
    Name("HealthRuns")

    Function("isAvailable") {
      HKHealthStore.isHealthDataAvailable()
    }

    Function("deviceId") {
      UIDevice.current.identifierForVendor?.uuidString
    }

    AsyncFunction("requestAccess") { () async throws in
      try await self.hidingHealthKitErrors {
        try await self.store.requestAuthorization(toShare: [], read: [.workoutType(), self.distanceType, self.heartRateType])
      }
    }

    AsyncFunction("readRuns") { (sinceMs: Double, anchor: String?) async throws -> RunChanges in
      try await self.hidingHealthKitErrors {
        try await self.readRuns(since: Date(timeIntervalSince1970: sinceMs / 1000), anchor: anchor)
      }
    }
  }

  private func readRuns(since: Date, anchor: String?) async throws -> RunChanges {
    let isRun = NSCompoundPredicate(andPredicateWithSubpredicates: [
      HKQuery.predicateForWorkouts(with: .running),
      HKQuery.predicateForSamples(withStart: since, end: nil, options: .strictStartDate)
    ])
    let query = HKAnchoredObjectQueryDescriptor(predicates: [.workout(isRun)], anchor: anchor.flatMap(decodeAnchor))
    let result = try await query.result(for: store)

    var runs: [HealthRun] = []
    for workout in result.addedSamples {
      // Some apps save only a total, with no distance samples in the workout: statistics are nil then.
      let distance = workout.statistics(for: distanceType)?.sumQuantity() ?? workout.totalDistance
      runs.append(HealthRun(
        uuid: workout.uuid.uuidString,
        startMs: workout.startDate.timeIntervalSince1970 * 1000,
        endMs: workout.endDate.timeIntervalSince1970 * 1000,
        durationS: workout.duration,
        distanceM: distance?.doubleValue(for: .meter()),
        avgHr: try await averageHeartRate(of: workout)
      ))
    }
    return RunChanges(
      runs: runs,
      deleted: result.deletedObjects.map(\.uuid.uuidString),
      anchor: try NSKeyedArchiver.archivedData(withRootObject: result.newAnchor, requiringSecureCoding: true).base64EncodedString()
    )
  }

  /// Other apps often save heart rate beside the workout, not in it: then average what was recorded during it.
  /// Throws only when the phone locks: the run would be stored without its heart rate and not be read again.
  private func averageHeartRate(of workout: HKWorkout) async throws -> Double? {
    let perMinute = HKUnit.count().unitDivided(by: .minute())
    if let average = workout.statistics(for: heartRateType)?.averageQuantity() {
      return average.doubleValue(for: perMinute)
    }
    let during = HKQuery.predicateForSamples(withStart: workout.startDate, end: workout.endDate)
    let query = HKStatisticsQueryDescriptor(predicate: .quantitySample(type: heartRateType, predicate: during), options: .discreteAverage)
    do {
      return try await query.result(for: store)?.averageQuantity()?.doubleValue(for: perMinute)
    } catch let error as HKError where error.code == .errorDatabaseInaccessible {
      throw error
    } catch {
      return nil
    }
  }

  /// An anchor that cannot be read counts as none: everything is read again.
  private func decodeAnchor(_ base64: String) -> HKQueryAnchor? {
    Data(base64Encoded: base64).flatMap { try? NSKeyedUnarchiver.unarchivedObject(ofClass: HKQueryAnchor.self, from: $0) }
  }

  /// HealthKit's own error text stays here: JavaScript gets a code and a fixed message.
  private func hidingHealthKitErrors<T>(_ work: () async throws -> T) async throws -> T {
    do {
      return try await work()
    } catch let error as HKError where error.code == .errorDatabaseInaccessible {
      throw Exception(name: "HealthLocked", description: "Apple Health is locked", code: "ERR_HEALTH_LOCKED")
    } catch {
      throw Exception(name: "HealthFailed", description: "Apple Health could not be read", code: "ERR_HEALTH")
    }
  }
}

struct HealthRun: Record {
  @Field var uuid: String = ""
  @Field var startMs: Double = 0
  @Field var endMs: Double = 0
  @Field var durationS: Double = 0
  @Field var distanceM: Double? = nil
  @Field var avgHr: Double? = nil
}

struct RunChanges: Record {
  @Field var runs: [HealthRun] = []
  @Field var deleted: [String] = []
  @Field var anchor: String = ""
}
