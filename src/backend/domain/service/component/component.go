package serviceComponent

// Client is the surface the interface depends on for what a window cannot do by itself.
//
// A web view has no file system: a browser file input hands the page a stand in for the path, so a feature that opens
// or writes a directory has to ask this side for the real one. Every native interaction of that kind lands here.
type Client interface {
	// PickDirectory opens the system's directory chooser and answers the path it returned.
	//
	// A dismissed chooser answers an empty string rather than an error: nothing went wrong, the reader changed their
	// mind, and the dialog that asked should simply stay open.
	PickDirectory() (string, error)
}
