import type { AlternativeApproach } from './alternativeApproaches';

export const STREAMS_FOURTH_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-streams-io-add-spaces-around-parentheses-in': [
    {
      id: 'replace-and-collapse-tokens',
      label: 'Replace and collapse tokens',
      goFile: 'replace-and-collapse-tokens.go',
      go: `import "strings"

func addSpacesAroundParenthesesIn(text string) string {
	expanded := strings.NewReplacer("(", " ( ", ")", " ) ").Replace(text)
	pieces := strings.Split(expanded, " ")
	var output strings.Builder
	for _, piece := range pieces {
		if piece == "" {
			continue
		}
		if output.Len() > 0 {
			output.WriteByte(' ')
		}
		output.WriteString(piece)
	}
	return output.String()
}
`,
      python: `def add_spaces_around_parentheses(text):
    expanded = text.replace("(", " ( ").replace(")", " ) ")
    return " ".join(piece for piece in expanded.split(" ") if piece)
`,
      java: `class Solution {
    String addSpacesAroundParentheses(String text) {
        String expanded = text.replace("(", " ( ").replace(")", " ) ");
        return expanded.replaceAll(" +", " ").replaceAll("^ | $", "");
    }
}
`,
    },
  ],
  'prep-streams-io-binary-tree-in-order-iterator': [
    {
      id: 'precomputed-inorder-values',
      label: 'Precomputed inorder values',
      goFile: 'precomputed-inorder-values.go',
      go: `type treeNode struct {
	val   int
	left  *treeNode
	right *treeNode
}

type binaryTreeInOrderIterator struct {
	values []int
	index  int
}

func newBinaryTreeInOrderIterator(root *treeNode) *binaryTreeInOrderIterator {
	iterator := &binaryTreeInOrderIterator{}
	var visit func(*treeNode)
	visit = func(node *treeNode) {
		if node == nil {
			return
		}
		visit(node.left)
		iterator.values = append(iterator.values, node.val)
		visit(node.right)
	}
	visit(root)
	return iterator
}

func (it *binaryTreeInOrderIterator) hasNext() bool {
	return it.index < len(it.values)
}

func (it *binaryTreeInOrderIterator) next() int {
	value := it.values[it.index]
	it.index++
	return value
}
`,
      python: `class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val, self.left, self.right = val, left, right

class BinaryTreeInOrderIterator:
    def __init__(self, root):
        self.values = []
        self.index = 0
        self._visit(root)

    def _visit(self, node):
        if node is None:
            return
        self._visit(node.left)
        self.values.append(node.val)
        self._visit(node.right)

    def has_next(self):
        return self.index < len(self.values)

    def next(self):
        value = self.values[self.index]
        self.index += 1
        return value
`,
      java: `import java.util.ArrayList;
import java.util.List;

class BinaryTreeInOrderIterator {
    static class TreeNode {
        int value;
        TreeNode left;
        TreeNode right;
    }

    private final List<Integer> values = new ArrayList<>();
    private int index;
    BinaryTreeInOrderIterator(TreeNode root) {
        visit(root);
    }

    boolean hasNext() {
        return index < values.size();
    }

    int next() {
        return values.get(index++);
    }

    private void visit(TreeNode node) {
        if (node == null) {
            return;
        }
        visit(node.left);
        values.add(node.value);
        visit(node.right);
    }
}
`,
    },
  ],
  'prep-streams-io-check-palindrome-in-stream': [
    {
      id: 'incremental-prefix-check',
      label: 'Incremental prefix check',
      goFile: 'incremental-prefix-check.go',
      go: `type palindromeStream struct {
	characters []byte
}

func newPalindromeStream() *palindromeStream {
	return &palindromeStream{}
}

func (ps *palindromeStream) letter(ch byte) bool {
	ps.characters = append(ps.characters, ch)
	return bytesArePalindrome(ps.characters)
}

func checkPalindromeInStream(chars []byte) bool {
	stream := newPalindromeStream()
	for _, ch := range chars {
		stream.letter(ch)
	}
	return bytesArePalindrome(stream.characters)
}

func bytesArePalindrome(chars []byte) bool {
	for left, right := 0, len(chars)-1; left < right; left, right = left+1, right-1 {
		if chars[left] != chars[right] {
			return false
		}
	}
	return true
}
`,
      python: `class PalindromeStream:
    def __init__(self):
        self.characters = []

    def letter(self, char):
        self.characters.append(char)
        return self._is_palindrome()

    def _is_palindrome(self):
        left = 0
        right = len(self.characters) - 1
        while left < right:
            if self.characters[left] != self.characters[right]:
                return False
            left += 1
            right -= 1
        return True

def check_palindrome_in_stream(characters):
    stream = PalindromeStream()
    for char in characters:
        stream.letter(char)
    return stream._is_palindrome()
`,
      java: `class PalindromeStream {
    private final StringBuilder characters = new StringBuilder();
    boolean letter(char ch) {
        characters.append(ch);
        return isPalindrome();
    }

    static boolean checkPalindromeInStream(String input) {
        PalindromeStream stream = new PalindromeStream();
        for (int index = 0; index < input.length(); index++) {
            stream.letter(input.charAt(index));
        }
        return stream.isPalindrome();
    }

    private boolean isPalindrome() {
        for (int left = 0, right = characters.length() - 1; left < right; left++, right--) {
            if (characters.charAt(left) != characters.charAt(right)) {
                return false;
            }
        }
        return true;
    }
}
`,
    },
  ],
  'prep-streams-io-clean-directories-recursively': [
    {
      id: 'postorder-directory-list',
      label: 'Postorder directory list',
      goFile: 'postorder-directory-list.go',
      go: `import (
	"os"
	"path/filepath"
	"sort"
)

func cleanDirectoriesRecursively(root string) error {
	directories := []string{}
	err := filepath.WalkDir(root, func(path string, entry os.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if entry.IsDir() {
			directories = append(directories, path)
		}
		return nil
	})
	if err != nil {
		return err
	}
	sort.Slice(directories, func(left, right int) bool {
		return len(directories[left]) > len(directories[right])
	})
	for _, directory := range directories {
		entries, readErr := os.ReadDir(directory)
		if readErr != nil {
			return readErr
		}
		if len(entries) == 0 {
			if removeErr := os.Remove(directory); removeErr != nil {
				return removeErr
			}
		}
	}
	return nil
}
`,
      python: `import os

def clean_directories_recursively(root):
    for directory, _, _ in os.walk(root, topdown=False):
        if not os.listdir(directory):
            os.rmdir(directory)
`,
      java: `import java.io.IOException;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.stream.Stream;

class Solution {
    void cleanDirectoriesRecursively(Path root) throws IOException {
        Files.walkFileTree(root, new SimpleFileVisitor<Path>() {
            @Override
            public FileVisitResult postVisitDirectory(Path directory, IOException error)
                    throws IOException {
                if (error != null) {
                    throw error;
                }
                try (Stream<Path> entries = Files.list(directory)) {
                    if (entries.findAny().isEmpty()) {
                        Files.delete(directory);
                    }
                }
                return FileVisitResult.CONTINUE;
            }
        });
    }
}
`,
    },
  ],
  'prep-streams-io-count-words-in-file': [
    {
      id: 'whole-file-field-split',
      label: 'Whole-file field split',
      goFile: 'whole-file-field-split.go',
      go: `import (
	"os"
	"strings"
)

func countWordsInFile(path string) (int, error) {
	contents, err := os.ReadFile(path)
	if err != nil {
		return 0, err
	}
	return len(strings.Fields(string(contents))), nil
}
`,
      python: `def count_words_in_file(path):
    with open(path, encoding="utf-8") as source:
        return len(source.read().split())
`,
      java: `import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

class Solution {
    long countWordsInFile(Path path) throws IOException {
        String text = Files.readString(path);
        long count = 0;
        boolean inWord = false;
        for (int offset = 0; offset < text.length();) {
            int codePoint = text.codePointAt(offset);
            if (Character.isWhitespace(codePoint) || Character.isSpaceChar(codePoint)) {
                inWord = false;
            } else if (!inWord) {
                count++;
                inWord = true;
            }
            offset += Character.charCount(codePoint);
        }
        return count;
    }
}
`,
    },
  ],
  'prep-streams-io-file-line-iterator': [
    {
      id: 'lookahead-buffered-reader',
      label: 'Lookahead buffered reader',
      goFile: 'lookahead-buffered-reader.go',
      go: `import (
	"bufio"
	"io"
	"os"
	"strings"
)

type fileLineIterator struct {
	reader   *bufio.Reader
	file     *os.File
	nextLine string
	ready    bool
	done     bool
	err      error
}

func newFileLineIterator(path string) (*fileLineIterator, error) {
	file, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	return &fileLineIterator{reader: bufio.NewReader(file), file: file}, nil
}

func (it *fileLineIterator) hasNext() bool {
	it.fill()
	return it.ready
}

func (it *fileLineIterator) next() string {
	it.fill()
	if !it.ready {
		panic("fileLineIterator: no line left")
	}
	line := it.nextLine
	it.nextLine = ""
	it.ready = false
	return line
}

func (it *fileLineIterator) close() error {
	if it.file == nil {
		return nil
	}
	return it.file.Close()
}

func (it *fileLineIterator) fill() {
	if it.ready || it.done {
		return
	}
	line, err := it.reader.ReadString('\\n')
	if err != nil && err != io.EOF {
		it.err = err
		it.done = true
		return
	}
	if err == io.EOF {
		it.done = true
	}
	if len(line) == 0 {
		return
	}
	line = strings.TrimSuffix(line, "\\n")
	line = strings.TrimSuffix(line, "\\r")
	it.nextLine = line
	it.ready = true
}
`,
      python: `class FileLineIterator:
    def __init__(self, path):
        self.file = open(path, encoding="utf-8")
        self.lines = iter(self.file)
        self.next_line = self._read_next()

    def _read_next(self):
        try:
            return next(self.lines).rstrip("\\n")
        except StopIteration:
            return None

    def has_next(self):
        return self.next_line is not None

    def next(self):
        if not self.has_next():
            raise StopIteration
        line = self.next_line
        self.next_line = self._read_next()
        return line

    def close(self):
        self.file.close()
`,
      java: `import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Iterator;
import java.util.NoSuchElementException;
import java.util.stream.Stream;

class FileLineIterator implements AutoCloseable {
    private final Stream<String> lines;
    private final Iterator<String> iterator;
    FileLineIterator(Path path) throws IOException {
        lines = Files.lines(path);
        iterator = lines.iterator();
    }

    boolean hasNext() {
        return iterator.hasNext();
    }

    String next() {
        if (!iterator.hasNext()) {
            throw new NoSuchElementException();
        }
        return iterator.next();
    }

    @Override
    public void close() {
        lines.close();
    }
}
`,
    },
  ],
};
