namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// Flight path of AMC's guided and vertically launched rounds, named by AMC's XML (&lt;trajectoryWorker&gt;). In the
    /// Standalone payload it stays a stub type, only so that value resolves: nothing reads it. The guided round steers by
    /// its def's guidance fields instead (<c>homingAcceleration</c> above 0; phase 5 Task 16, Standalone/Things/GuidedFlight.cs).
    /// The CE payload's class of the same name, which does the steering with Combat Extended, is in
    /// BackendCE/TrajectoryWorkers.cs.
    /// </summary>
    public class VLSTrajectoryWorker
    {
    }
}
