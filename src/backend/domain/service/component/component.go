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
	// PickFile opens the system's file chooser and answers the chosen file with its content.
	//
	// The content travels back because the page cannot read the path: a data URL is the only form an image element can
	// render without the web view being granted access to the file system. A dismissed chooser answers an empty
	// result rather than an error, for the same reason a dismissed directory chooser does.
	PickFile(input PickFileInputDto) (PickFileResultDto, error)
}

// PickFileInputDto narrows what a file chooser offers.
type PickFileInputDto struct {
	// Title is the caption the chooser prints, empty for the platform default.
	Title string `json:"title"`
	// Extensions are the file suffixes the chooser accepts, written without the dot: svg, png.
	//
	// The list is enforced twice: the chooser filters by it, and the service checks the chosen name again, because a
	// chooser that lets the reader type a name can still hand back anything.
	Extensions []string `json:"extensions"`
	// MaxBytes refuses a file larger than this before reading it, 0 for no cap.
	MaxBytes int64 `json:"maxBytes"`
}

// PickFileResultDto is the chosen file: where it was, what it is called, and what it holds.
type PickFileResultDto struct {
	// Path is the absolute path the chooser answered.
	Path string `json:"path"`
	// Name is the file name without its directory.
	Name string `json:"name"`
	// Mime is the media type derived from the extension.
	Mime string `json:"mime"`
	// DataURL is the file content as a data URL, which is what an image element can render from a local file.
	DataURL string `json:"dataUrl"`
}
