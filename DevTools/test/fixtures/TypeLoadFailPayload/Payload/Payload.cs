namespace AbsolutelyMoreCannons.TypeLoadFixture
{
    /// <summary>Its base type lives in MissingDep.dll, which is not deployed next to this DLL.</summary>
    public class DerivedFromMissing : MissingDep.MissingBase
    {
    }
}
